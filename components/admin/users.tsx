import { PageHeader } from '@/components/PageHeader';
import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/router";
import Link from "next/link";
import { useUser, useSupabaseClient } from "@supabase/auth-helpers-react";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Card, CardContent } from '@/components/ui/card';
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Loader2, ArrowLeft, Edit, Trash2 } from "lucide-react";
import { EditUserDialog } from "@/components/EditUserDialog";
import { useVisitorT } from '@/components/platform/visitor';

interface UserProfile {
  id: string;
  full_name: string | null;
  username: string | null;
  role: string | null;
  created_at: string;
}

export default function ManageUsersPage() {
  const { t, date } = useVisitorT();
  const supabase = useSupabaseClient();
  const user = useUser();
  const router = useRouter();

  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        throw new Error("Not authenticated");
      }

      const res = await fetch("/api/admin/users", {
        headers: {
          Authorization: `Bearer ${session.access_token}`,
        },
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.error || `Request failed: ${res.status}`);
      }

      const data: UserProfile[] = await res.json();
      setUsers(data || []);
    } catch (err: any) {
      setError(t(err.message || "Unknown error"));
      console.error("Error fetching users:", err);

      // redirect if auth issue
      if (err.message.includes("Forbidden") || err.message.includes("Not authenticated")) {
        router.replace("/admin/login?error=permission-denied");
      }
    } finally {
      setLoading(false);
    }
  }, [supabase, router]);

  useEffect(() => {
    if (user) {
      fetchUsers();
    } else if (user === null) {
      router.replace("/admin/login");
    }
  }, [user, fetchUsers, router]);

  const handleUserUpdate = () => {
    setEditingUser(null);
    fetchUsers();
  };

  if (loading) {
    return (
      <p role="status" className="page text-sm text-muted-foreground">{t('Loading…')}</p>
    );
  }

  return (
    <>
      <EditUserDialog
        isOpen={!!editingUser}
        onClose={() => setEditingUser(null)}
        user={editingUser}
        onUserUpdate={handleUserUpdate}
      />
      <main className="page">
        <PageHeader title={t('Users')} description={t('Members: {n}', { n: users.length })} back={{ href: '/admin', label: t('Admin') }} />

          <Card>
            <CardContent className="pt-4 sm:pt-5">
              {error ? (
                <div className="text-destructive text-center py-10">
                  {t('Error loading users: {error}', { error })}
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t('Full Name')}</TableHead>
                      <TableHead>{t('Username')}</TableHead>
                      <TableHead>{t('Role')}</TableHead>
                      <TableHead>{t('Joined On')}</TableHead>
                      <TableHead className="text-end">{t('Actions')}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {users.map((u) => (
                      <TableRow key={u.id}>
                        <TableCell className="font-medium">
                          {u.full_name || "–"}
                        </TableCell>
                        <TableCell>{u.username || "–"}</TableCell>
                        <TableCell>
                          <Badge
                            variant={u.role === "admin" ? "destructive" : "secondary"}
                          >
                            {t(u.role || "user")}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          {date(u.created_at)}
                        </TableCell>
                        <TableCell>
                          <div className="flex justify-end gap-2">
                          <Button
                            variant="outline"
                            size="icon"
                            aria-label={t('Edit {name}', { name: u.full_name || u.username || t('member') })}
                            onClick={() => setEditingUser(u)}
                          >
                            <Edit className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="destructive"
                            size="icon"
                            disabled
                            title={t('Delete requires server-side implementation')}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
      </main>
    </>
  );
}
