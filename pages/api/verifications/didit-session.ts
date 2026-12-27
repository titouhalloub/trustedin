// Creates a Didit session and records its provider session ID before returning the URL.
import type { NextApiRequest, NextApiResponse } from 'next';
import { getBaseUrl } from '@/lib/baseUrl';
import { requireUser } from '@/lib/orgAccess';
import { enforceRateLimit } from '@/lib/rateLimit';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).end('Method Not Allowed');
  }

  try {
    const ctx = await requireUser(req, res);
    if (!ctx) return;
    const { user, admin: supabase } = ctx;
    // Each session is billed by Didit.
    if (!(await enforceRateLimit(supabase, res, { action: 'didit-session', userId: user.id, max: 5, windowSeconds: 86400 }))) return;

    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('id')
      .eq('id', user.id)
      .single();
    if (profileError || !profile) return res.status(404).json({ error: 'Profile not found' });

    const diditApiKey = process.env.DIDIT_API_KEY;
    if (!diditApiKey) {
      console.error('Didit API key is not configured.');
      return res.status(503).json({ error: 'Verification provider is not configured.' });
    }

    const payload = {
      workflow_id: process.env.DIDIT_WORKFLOW_ID || '177924b6-47b3-4744-807e-ea195de3ad3d',
      vendor_data: profile.id,
      callback: `${getBaseUrl()}/settings/verification/callback`,
      language: 'en',
      contact_details: { email: user.email },
    };

    const response = await fetch('https://verification.didit.me/v2/session/', {
      method: 'POST',
      headers: {
        accept: 'application/json',
        'content-type': 'application/json',
        'x-api-key': diditApiKey,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(15000),
    });

    const providerResponse = await response.json();
    const sessionUrl = providerResponse.verification_url || providerResponse.url;
    const providerSessionId = providerResponse.session_id || providerResponse.id;

    if (!response.ok || !sessionUrl || !providerSessionId) {
      console.error('Didit session creation failed.');
      return res.status(502).json({ error: 'Could not create a verification session.' });
    }

    // Store the exact provider session association. The document URL is intentionally null:
    // a provider session is not a user-uploaded document.
    const { error: insertError } = await supabase.from('verification_submissions').insert({
      user_id: user.id,
      verification_type: 'didit',
      target_entity_id: null,
      document_url: null,
      status: 'pending',
      provider_session_id: String(providerSessionId),
    });
    if (insertError) {
      console.error('Could not persist Didit session association.');
      return res.status(500).json({ error: 'Could not save verification session.' });
    }

    // Earlier checks that were opened and left are closed. If one of them is still finished later, its result is accepted.
    const { error: closeError } = await supabase.from('verification_submissions').update({ status: 'abandoned' })
      .eq('user_id', user.id).eq('verification_type', 'didit').eq('status', 'pending')
      .is('provider_event_id', null).neq('provider_session_id', String(providerSessionId));
    if (closeError) console.error('Earlier Didit sessions could not be closed:', closeError.message);

    return res.status(200).json({ session_url: sessionUrl });
  } catch {
    console.error('Didit session handler failed.');
    return res.status(500).json({ error: 'Could not create a verification session.' });
  }
}
