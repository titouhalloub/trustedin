"use client"

import { useState, useEffect } from "react"
import { useSupabaseClient } from "@supabase/auth-helpers-react"
import { useToast } from "@/components/ui/use-toast"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { useVisitorT } from '@/components/platform/visitor';

interface UserProfile {
  id: string;
  full_name: string | null;
  username: string | null;
  role: string | null;
}

interface EditUserDialogProps {
  isOpen: boolean;
  onClose: () => void;
  user: UserProfile | null;
  onUserUpdate: () => void;
}

export const EditUserDialog = ({ isOpen, onClose, user, onUserUpdate }: EditUserDialogProps) => {
  const { t } = useVisitorT();
  const { toast } = useToast();
  const supabase = useSupabaseClient();
  const [formData, setFormData] = useState({
    full_name: "",
    username: "",
    role: "user",
  });
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (user) {
      setFormData({
        full_name: user.full_name || "",
        username: user.username || "",
        role: user.role || "user",
      });
    }
  }, [user]);

  if (!user) return null;

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { id, value } = e.target;
    setFormData((prev) => ({ ...prev, [id]: value }));
  };

  const handleRoleChange = (value: string) => {
    setFormData((prev) => ({ ...prev, role: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);

    const { error } = await supabase
      .from("profiles")
      .update({
        full_name: formData.full_name,
        username: formData.username,
        role: formData.role,
      })
      .eq("id", user.id);

    setIsSaving(false);

    if (error) {
      if (error.code === '23505') {
        toast({
          variant: "destructive",
          title: t('Username Taken'),
          description: t('This username is already in use. Please choose another one.'),
        });
      } else {
        toast({
          variant: "destructive",
          title: t('Error updating user'),
          description: t(error.message),
        });
      }
    } else {
      toast({
        title: t('User updated successfully'),
        description: t('{name}\'s profile has been updated.', { name: formData.full_name }),
      });
      onUserUpdate();
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-[425px]">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle>{t('Edit User')}</DialogTitle>
            <DialogDescription>
              {t('Make changes to the user\'s profile here. Click save when you\'re done.')}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid grid-cols-4 items-center gap-4"><Label htmlFor="full_name" className="text-end">{t('Full Name')}</Label><Input id="full_name" value={formData.full_name} onChange={handleInputChange} className="col-span-3" /></div>
            <div className="grid grid-cols-4 items-center gap-4"><Label htmlFor="username" className="text-end">{t('Username')}</Label><Input id="username" value={formData.username} onChange={handleInputChange} className="col-span-3" /></div>
            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="role" className="text-end">{t('Role')}</Label>
              <Select value={formData.role} onValueChange={handleRoleChange}>
                <SelectTrigger className="col-span-3"><SelectValue placeholder={t('Select a role')} /></SelectTrigger>
                <SelectContent><SelectItem value="user">{t('User')}</SelectItem><SelectItem value="admin">{t('Administrator')}</SelectItem></SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>{t('Cancel')}</Button>
            <Button type="submit" disabled={isSaving}>{isSaving ? t('Saving…') : t('Save Changes')}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};