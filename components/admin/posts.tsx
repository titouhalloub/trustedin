"use client";

import { PageHeader } from '@/components/PageHeader';
import { useState, useEffect, useCallback } from "react";
import { useUser } from "@supabase/auth-helpers-react";
import { useUserRole } from "@/hooks/useUserRole";
import { useRouter } from "next/router";
import Link from "next/link";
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
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { MoreHorizontal, Loader2, ArrowLeft } from "lucide-react";
import { useVisitorT } from '@/components/platform/visitor';

// Define the types for our data
interface Post {
  id: number;
  content: string;
  created_at: string;
  author: { full_name: string | null; username: string | null } | null;
}

const PostsManagementPage = () => {
  const { t, date } = useVisitorT();
  const user = useUser();
  // useUser() returns undefined while loading, null when signed out, User object when ready
  const authLoading = user === undefined;
  const { role, loading: roleLoading } = useUserRole();
  const router = useRouter();

  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [pageSize, setPageSize] = useState(25);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const lastPage = Math.max(1, Math.ceil(total / pageSize));

  // Security check: Redirect if not an admin
  useEffect(() => {
    if (!authLoading && !roleLoading) {
      if (!user || role !== "admin") {
        router.replace("/auth");
      }
    }
  }, [user, role, authLoading, roleLoading, router]);

  const fetchPosts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/posts?page=${page}`);
      if (!res.ok) throw new Error(`Request failed: ${res.status}`);
      const data = await res.json();
      setPosts(data.posts);
      setTotal(data.total);
      setPageSize(data.pageSize);
    } catch (err: any) {
      setError(t(err.message));
      console.error("Error fetching posts:", err);
    } finally {
      setLoading(false);
    }
  }, [page]);

  const deletePost = async (post: Post) => {
    if (!window.confirm(t('Delete this post for everyone? This cannot be undone.\n\n"{value}"', { value: (post.content || '').slice(0, 120) }))) return;
    setDeletingId(post.id);
    setError(null);
    try {
      const res = await fetch(`/api/admin/posts?id=${encodeURIComponent(String(post.id))}`, { method: "DELETE" });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "The post could not be deleted.");
      if (posts.length === 1 && page > 1) setPage(page - 1);
      else await fetchPosts();
    } catch (err: any) {
      setError(t(err.message));
    } finally {
      setDeletingId(null);
    }
  };

  useEffect(() => {
    if (user && role === "admin") {
      fetchPosts();
    }
  }, [user, role, fetchPosts]);

  if (authLoading || roleLoading || !user || role !== "admin") {
    return (
      <p role="status" className="page text-sm text-muted-foreground">{t('Loading…')}</p>
    );
  }

  return (
      <main className="page">
        <PageHeader title={t('Posts')} description={t('Posts: {total}. Newest first.', { total })} back={{ href: '/admin', label: t('Admin') }} />

        <Card>
          <CardContent className="pt-4 sm:pt-5">
            {loading ? (
              <div className="flex justify-center items-center py-10">
                <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
              </div>
            ) : error ? (
              <div className="text-destructive text-center py-10">
                {t('Error loading posts: {error}', { error })}
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('Content')}</TableHead>
                    <TableHead>{t('Author')}</TableHead>
                    <TableHead>{t('Created At')}</TableHead>
                    <TableHead className="text-end">{t('Actions')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {posts.map((post) => (
                    <TableRow key={post.id}>
                      <TableCell className="font-medium max-w-sm truncate">
                        {post.content}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-col">
                          <span>{post.author?.full_name || "–"}</span>
                          <span className="text-xs text-muted-foreground">
                            <bdi>@{post.author?.username || "–"}</bdi>
                          </span>
                        </div>
                      </TableCell>
                      <TableCell>
                        {date(post.created_at)}
                      </TableCell>
                      <TableCell className="text-end">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" className="h-8 w-8 p-0" disabled={deletingId === post.id}>
                              <span className="sr-only">{t('Open menu')}</span>
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem className="text-destructive" onSelect={() => deletePost(post)}>
                              {t('Delete')}
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
            {!loading && total > pageSize && (
              <div className="mt-4 flex items-center justify-end gap-3 text-sm">
                <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>{t('Previous')}</Button>
                <span>{t('Page {page} of {lastPage}', { page, lastPage })}</span>
                <Button variant="outline" size="sm" disabled={page >= lastPage} onClick={() => setPage(page + 1)}>{t('Next')}</Button>
              </div>
            )}
          </CardContent>
        </Card>
      </main>
  );
};

export default PostsManagementPage;
