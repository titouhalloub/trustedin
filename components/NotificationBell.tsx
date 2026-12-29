import { AnimatePresence, m } from '@/components/motion';
import { useState, useEffect } from 'react';
import { useUser, useSupabaseClient } from '@supabase/auth-helpers-react';
import { Bell, ClipboardCheck, UserPlus, Heart, UserCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useRouter } from 'next/router';
import { useT } from '@/components/platform/kit';
import { rich } from '@/components/platform/visitor';

interface Notification {
  id: number;
  type: 'new_follower' | 'connection_accepted' | 'connection_request' | 'assessment_invite' | 'assessment_scored' | 'application_update' | 'appeal_answered' | 'after_hire' | 'after_hire_employer' | 'proof_confirmed' | 'proof_answer';
  read: boolean;
  created_at: string;
  actor: {
    id: string;
    full_name: string | null;
  };
}

export function NotificationBell() {
  const supabase = useSupabaseClient();
  const user = useUser();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const router = useRouter();
  const { dir, t, ago } = useT();

  useEffect(() => {
    if (!user || !supabase) return;

    const fetchNotifications = async () => {
      const { data, error } = await supabase
        .from('notifications')
        .select('*, actor:actor_id(id, full_name)')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(10);

      if (error) {
        console.error('Error fetching notifications:', error);
      } else {
        setNotifications(data);
        setUnreadCount(data.filter(n => !n.read).length);
      }
    };

    fetchNotifications();

    const channel = supabase
      .channel('public:notifications')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${user.id}` },
        () => {
          // Simple refetch on new notification.
          // For a more advanced implementation, you could fetch just the new notification and prepend it.
          fetchNotifications();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user, supabase]);

  const getNotificationContent = (notification: Notification) => {
    const actorName = notification.actor?.full_name || t('Someone');
    switch (notification.type) {
      case 'new_follower':
        return {
          icon: <Heart className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />,
          text: rich(t('{name} started following you.'), { name: <b>{actorName}</b> }),
          href: `/${notification.actor?.id}`
        };
      case 'connection_accepted':
        return {
          icon: <UserCheck className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />,
          text: rich(t('{name} accepted your connection request.'), { name: <b>{actorName}</b> }),
          href: `/${notification.actor?.id}`
        };
      case 'assessment_invite': case 'assessment_scored':
        return {
          icon: <ClipboardCheck className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />,
          text: notification.type === 'assessment_invite' ? rich(t('{name} invited you to take a test.'), { name: <b>{actorName}</b> }) : rich(t('{name} scored your test.'), { name: <b>{actorName}</b> }),
          href: '/skills'
        };
      case 'application_update': case 'appeal_answered':
        return {
          icon: <Bell className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />,
          text: notification.type === 'application_update' ? t('There is news about your application.') : t('Your request for another look was answered.'),
          href: '/appeals'
        };
      case 'after_hire': case 'after_hire_employer':
        return {
          icon: <ClipboardCheck className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />,
          text: t('There is something to check about a new job.'),
          href: notification.type === 'after_hire' ? '/my-proof/after-hire' : '/org/after-hire'
        };
      case 'proof_confirmed': case 'proof_answer':
        return {
          icon: <ClipboardCheck className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />,
          text: notification.type === 'proof_confirmed' ? t('A partner confirmed one of your skills.') : t('A partner answered about one of your skills.'),
          href: '/my-proof'
        };
      case 'connection_request':
        return {
          icon: <UserPlus className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />,
          text: rich(t('{name} sent you a connection request.'), { name: <b>{actorName}</b> }),
          href: '/network'
        };
      default:
        return {
          icon: <Bell className="h-4 w-4 text-muted-foreground mt-0.5" />,
          text: t('You have a new notification.'),
          href: '/network'
        };
    }
  };

  const handleNotificationClick = (notification: Notification) => {
    // Mark as read optimistically
    const newNotifications = notifications.map(n => n.id === notification.id ? { ...n, read: true } : n);
    setNotifications(newNotifications);
    setUnreadCount(newNotifications.filter(n => !n.read).length);

    // Mark as read in DB
    supabase.from('notifications').update({ read: true }).eq('id', notification.id).then();

    // Navigate
    const { href } = getNotificationContent(notification);
    router.push(href);
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label={unreadCount > 0 ? t('Notifications, {n} unread', { n: unreadCount }) : t('Notifications')}>
          <m.span key={unreadCount} className="inline-flex" initial={false} animate={unreadCount > 0 ? { rotate: [0, 14, -12, 8, -4, 0] } : { rotate: 0 }} transition={{ duration: 0.7 }}><Bell className="h-5 w-5" /></m.span>
          <AnimatePresence>
            {unreadCount > 0 && <m.span aria-hidden initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} className="absolute end-1.5 top-1.5 h-2 w-2 rounded-full bg-blue-500 ring-2 ring-background" />}
          </AnimatePresence>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align={dir === 'rtl' ? 'start' : 'end'} className="max-h-[70dvh] w-80 overflow-y-auto">
        <DropdownMenuLabel>{t('Notifications')}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {notifications.length > 0 ? notifications.map(n => {
          const { icon, text } = getNotificationContent(n);
          return (
            <DropdownMenuItem key={n.id} onClick={() => handleNotificationClick(n)} className="flex items-start gap-3">
              {icon}
              <div className="min-w-0 flex-1">
                <p className="text-sm">{text}</p>
                <p className="text-xs text-muted-foreground">{ago(n.created_at)}</p>
              </div>
              {!n.read && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-blue-500"><span className="sr-only">{t('Unread')}</span></span>}
            </DropdownMenuItem>
          )
        }) : <p className="p-4 text-sm text-muted-foreground text-center">{t('No notifications yet.')}</p>}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}