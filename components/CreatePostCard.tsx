import { useRef, useState } from 'react';
import { useSupabaseClient, useUser } from '@supabase/auth-helpers-react';
import { ImagePlus, X } from 'lucide-react';
import { UserAvatar } from '@/components/UserAvatar';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmojiPicker } from '@/components/ui/emoji-picker';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/components/ui/use-toast';
import { useVisitorT } from '@/components/platform/visitor';

const MAX_IMAGE_MB = 10;

interface CreatePostCardProps {
  profile: { full_name?: string | null; avatar_url?: string | null };
  onPost: (newPost: any) => void;
}

export function CreatePostCard({ profile, onPost }: CreatePostCardProps) {
  const { t } = useVisitorT();
  const user = useUser();
  const supabase = useSupabaseClient();
  const { toast } = useToast();
  const fileInput = useRef<HTMLInputElement>(null);
  const [content, setContent] = useState('');
  const [audience, setAudience] = useState('anyone');
  const [image, setImage] = useState<{ file: File; preview: string } | null>(null);
  const [posting, setPosting] = useState(false);

  const removeImage = () => {
    if (image) URL.revokeObjectURL(image.preview);
    setImage(null);
    if (fileInput.current) fileInput.current.value = '';
  };

  const chooseImage = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/') || file.size > MAX_IMAGE_MB * 1024 * 1024) {
      event.target.value = '';
      toast({ variant: 'destructive', title: t('Choose another file'), description: t('Use a picture of up to {max} MB.', { max: MAX_IMAGE_MB }) });
      return;
    }
    if (image) URL.revokeObjectURL(image.preview);
    setImage({ file, preview: URL.createObjectURL(file) });
  };

  const publish = async () => {
    if ((!content.trim() && !image) || !user) return;
    setPosting(true);
    try {
      const media: string[] = [];
      if (image) {
        const name = image.file.name.replace(/[^\w.-]+/g, '_');
        const { data, error } = await supabase.storage.from('post_media').upload(`${user.id}/${Date.now()}_${name}`, image.file);
        if (error) throw error;
        media.push(supabase.storage.from('post_media').getPublicUrl(data.path).data.publicUrl);
      }
      const { data, error } = await supabase.from('posts')
        .insert({ content: content.trim(), audience, media_urls: media, author_id: user.id }).select().single();
      if (error) throw error;
      onPost(data);
      setContent('');
      removeImage();
    } catch (error) {
      console.error('Could not publish the post:', error);
      // The text and the picture stay, so nothing has to be written twice.
      toast({ variant: 'destructive', title: t('Your post was not published'), description: t('Please try again.') });
    } finally {
      setPosting(false);
    }
  };

  return (
    <Card>
      <div className="flex gap-3 p-4 pb-2 sm:px-5">
        <UserAvatar name={profile.full_name} src={profile.avatar_url} />
        <div className="min-w-0 flex-1">
          <Textarea dir="auto" aria-label={t('Write a post')} placeholder={t('Share something with your network')} value={content} maxLength={5000} onChange={(e) => setContent(e.target.value)}
            className="min-h-16 resize-none bg-transparent px-0 shadow-none [field-sizing:content] hover:shadow-none focus:shadow-none" />
          {image && (
            <div className="relative mt-2 w-fit">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={image.preview} alt={t('Picture to post')} className="max-h-60 rounded-md border" />
              <Button size="icon" variant="outline" className="absolute end-2 top-2 h-8 w-8" onClick={removeImage} aria-label={t('Remove the picture')}><X className="h-4 w-4" /></Button>
            </div>
          )}
        </div>
      </div>
      <div className="flex items-center gap-1 border-t px-3 py-2">
        <input type="file" ref={fileInput} onChange={chooseImage} className="hidden" accept="image/*" />
        <Button variant="ghost" size="icon" aria-label={t('Add a picture')} title={t('Add a picture')} onClick={() => fileInput.current?.click()}><ImagePlus className="h-4 w-4" /></Button>
        <EmojiPicker onSelect={(emoji) => setContent((text) => text + emoji)} />
        <select aria-label={t('Who can see this post')} value={audience} onChange={(e) => setAudience(e.target.value)} className="me-1 ms-auto h-9 rounded-md bg-transparent px-2 text-sm text-muted-foreground hover:bg-accent">
          <option value="anyone">{t('Anyone')}</option><option value="connections">{t('Connections')}</option><option value="private">{t('Only me')}</option>
        </select>
        <Button onClick={publish} disabled={(!content.trim() && !image) || posting}>{posting ? t('Posting…') : t('Post')}</Button>
      </div>
    </Card>
  );
}
