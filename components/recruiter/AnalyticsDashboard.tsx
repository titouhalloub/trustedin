"use client";

import { useState, useEffect, useCallback } from 'react';
import { useSupabaseClient, useUser } from '@supabase/auth-helpers-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { useT } from '@/components/platform/kit';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Loader2 } from 'lucide-react';
import { useToast } from '@/components/ui/use-toast';

interface AnalyticsData {
  total_applicants: number;
  open_jobs: number;
  total_hired: number;
  applicants_per_month: { name: string; applicants: number }[];
  pipeline_stats: { [key: string]: number };
}


const AXIS = { fontSize: 12, stroke: 'hsl(var(--muted-foreground))', tickLine: false, axisLine: false };

export const AnalyticsDashboard = () => {
  const { t, dir } = useT();
  const supabase = useSupabaseClient();
  const user = useUser();
  const { toast } = useToast();
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchAnalytics = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const { data: analyticsData, error } = await supabase
        .rpc('get_recruiter_analytics', { p_recruiter_id: user.id })
        .single();

      if (error) throw error;

      setData(analyticsData as AnalyticsData);
    } catch (error: any) {
      toast({
        title: t('Error fetching analytics'),
        description: error.message,
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  }, [user, supabase, toast]);

  useEffect(() => {
    fetchAnalytics();
  }, [fetchAnalytics]);

  if (loading) {
    return (
      <div className="flex justify-center items-center h-64">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!data) {
    return <p className="text-sm text-muted-foreground">{t('The numbers could not be loaded. Please try again later.')}</p>;
  }

  const pipelineData = [
    { name: t('Applied'), count: data.pipeline_stats?.applied || 0 },
    { name: t('Screening'), count: data.pipeline_stats?.screening || 0 },
    { name: t('Interview'), count: data.pipeline_stats?.interview || 0 },
    { name: t('Offer'), count: data.pipeline_stats?.offer || 0 },
    { name: t('Hired'), count: data.pipeline_stats?.hired || 0 },
  ];

  return (
    <div className="space-y-6">
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>{t('Applicants')}</CardTitle>
          </CardHeader>
          <CardContent><div className="text-4xl font-semibold">{data.total_applicants}</div></CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{t('Open jobs')}</CardTitle>
          </CardHeader>
          <CardContent><div className="text-4xl font-semibold">{data.open_jobs}</div></CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{t('Hired')}</CardTitle>
          </CardHeader>
          <CardContent><div className="text-4xl font-semibold">{data.total_hired}</div></CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t('Applicants per month')}</CardTitle>
        </CardHeader>
        <CardContent>
          <div dir="ltr"><ResponsiveContainer width="100%" height={300}>
            <BarChart data={data.applicants_per_month}>
              <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
              <XAxis dataKey="name" reversed={dir === 'rtl'} {...AXIS} />
              <YAxis allowDecimals={false} orientation={dir === 'rtl' ? 'right' : 'left'} {...AXIS} width={32} />
              <Tooltip cursor={{ fill: 'hsl(var(--muted))' }} contentStyle={{ background: 'hsl(var(--popover))', border: '1px solid hsl(var(--border))', borderRadius: 6, fontSize: 13 }} />
              <Bar dataKey="applicants" name={t('Applicants')} fill="hsl(var(--primary))" radius={[3, 3, 0, 0]} maxBarSize={40} />
            </BarChart>
          </ResponsiveContainer></div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t('Hiring pipeline')}</CardTitle>
        </CardHeader>
        <CardContent>
          <div dir="ltr"><ResponsiveContainer width="100%" height={300}>
            <BarChart data={pipelineData} layout="vertical">
              <CartesianGrid horizontal={false} stroke="hsl(var(--border))" />
              <XAxis type="number" reversed={dir === 'rtl'} allowDecimals={false} {...AXIS} />
              <YAxis type="category" dataKey="name" orientation={dir === 'rtl' ? 'right' : 'left'} {...AXIS} width={80} />
              <Tooltip cursor={{ fill: 'hsl(var(--muted))' }} contentStyle={{ background: 'hsl(var(--popover))', border: '1px solid hsl(var(--border))', borderRadius: 6, fontSize: 13 }} />
              <Bar dataKey="count" name={t('People')} fill="hsl(var(--primary))" radius={dir === 'rtl' ? [3, 0, 0, 3] : [0, 3, 3, 0]} maxBarSize={24} />
            </BarChart>
          </ResponsiveContainer></div>
        </CardContent>
      </Card>
    </div>
  );
};
