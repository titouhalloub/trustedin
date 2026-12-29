import { useState, useEffect, useRef } from 'react';
import { useChat } from '@/contexts/ChatContext';
import { useSupabaseClient } from '@supabase/auth-helpers-react';
import { Conversation } from '@/contexts/ChatContext';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Send, X, Paperclip } from 'lucide-react';
import { useToast } from '@/components/ui/use-toast';
import { Message } from './Message';
import { Avatar, AvatarFallback, AvatarImage } from '../ui/avatar';
import { useLinkPreview } from './useLinkPreview';
import { useMessages } from './useMessages';
import { MessageHistoryStatus } from './MessageHistoryStatus';
import { ForwardDialog } from './ForwardDialog';
import { EmojiPicker } from '@/components/ui/emoji-picker';
import type { MessageType } from './Message';
import { useVisitorT } from '@/components/platform/visitor';

const getInitials = (name?: string | null) => (name || '').split(' ').filter(Boolean).map(n => n[0]).join('').toUpperCase().slice(0, 2);

interface FloatingChatWindowProps {
  conversation: Conversation;
  currentUser: any; // Using 'any' for now, but should be a specific User/Profile type
}

export function FloatingChatWindow({ conversation, currentUser }: FloatingChatWindowProps) {
  const { t } = useVisitorT();
  const { closeChat } = useChat();
  const { toast } = useToast();
  const supabase = useSupabaseClient();
  const { messages: rows, loading, failed, hasOlder, loadingOlder, loadOlder, addOwn } = useMessages(conversation.id, currentUser.id, 'floating-chat');
  const messages = rows as any[];
  const [newMessage, setNewMessage] = useState('');
  const [forwardMsg, setForwardMsg] = useState<MessageType | null>(null);
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [mediaPreview, setMediaPreview] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { url: draftUrl, linkPreview, loading: isFetchingPreview, request: addLinkPreview, clear: clearLinkPreview } =
    useLinkPreview(newMessage, !!mediaFile);

  const participant = conversation.other_participant;

  const scrollToBottom = () => {
    // Scroll only the message list. scrollIntoView would also scroll the whole page up and down.
    const list = messagesEndRef.current?.parentElement;
    if (list) list.scrollTo({ top: list.scrollHeight, behavior: "smooth" });
  };

  const lastId = messages[messages.length - 1]?.id;
  useEffect(scrollToBottom, [lastId]);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();

    if ((newMessage.trim() === '' && !mediaFile) || !currentUser) {
      return;
    }

    let media_url: string | null = null;
    let media_type: string | null = null;

    // 1. Upload media if it exists
    if (mediaFile) {
      const safeName = mediaFile.name.replace(/[\\/?#%\u0000-\u001f\u007f]/g, '_');
      const filePath = `chat_media/${conversation.id}/${Date.now()}-${safeName}`;
      const { data: uploadData, error: uploadError } = await supabase.storage
        .from('chat_media')
        .upload(filePath, mediaFile);

      if (uploadError) {
        toast({ title: t('That did not work'), description: t('Failed to upload file: {message}', { message: uploadError.message }), variant: "destructive" });
        return;
      }

      // Same stored form as before, so tabs on the previous version keep working during
      // rollout. Viewers sign the path inside it; the link itself stops working once private.
      const { data: urlData } = supabase.storage.from('chat_media').getPublicUrl(uploadData.path);
      media_url = urlData.publicUrl;
      media_type = mediaFile.type.startsWith('image/') ? 'image' : 'file';
    }

    // 2. Insert message record
    const messageToInsert: any = {
      content: newMessage,
      sender_id: currentUser.id,
      conversation_id: conversation.id,
      media_url,
      media_type,
    };

    // Attach link preview if it exists
    if (linkPreview && !mediaFile) {
      messageToInsert.link_preview = linkPreview;
    }

    const { data, error } = await supabase.from('messages').insert(messageToInsert).select();

    // If there's an explicit error OR if the insert was silently aborted by RLS (data is null/empty), show an error.
    if (error || !data || data.length === 0) {
      console.error('Error sending message:', error);
      toast({
        title: t('That did not work'),
        description: t(error?.message || 'The message was not sent. You may not have permission, or the connection was lost.'),
        variant: "destructive",
      });
    } else {
      // The message was sent. Now, add it to the local state to make it appear instantly.
      const newMessageWithSender = {
        ...data[0],
        sender: {
          id: currentUser.id,
          full_name: currentUser.user_metadata.full_name,
          avatar_url: currentUser.user_metadata.avatar_url,
        }
      };
      addOwn(newMessageWithSender);
      setNewMessage('');
      removeMedia();
      clearLinkPreview();
    }
  };

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      setMediaFile(file);
      clearLinkPreview(); // Disable link preview when a file is selected
      if (file.type.startsWith('image/')) {
        setMediaPreview(URL.createObjectURL(file));
      } else {
        // Use a special string to indicate a generic file
        setMediaPreview('file');
      }
    }
  };

  const removeMedia = () => {
    setMediaFile(null);
    setMediaPreview(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  if (!participant) return null;

  return (
    <div className="w-80 h-[450px] bg-background border border-border rounded-t-lg shadow-card flex flex-col">
      <header className="flex items-center justify-between p-2 border-b bg-card cursor-pointer rounded-t-lg">
        <div className="flex items-center gap-2">
          <Avatar className="h-8 w-8">
            <AvatarImage src={participant.avatar_url ?? undefined} />
            <AvatarFallback>{getInitials(participant.full_name)}</AvatarFallback>
          </Avatar>
          <p className="font-semibold text-sm">{participant.full_name}</p>
        </div>
        <Button variant="ghost" size="icon" className="h-7 w-7" aria-label={t('Close chat')} onClick={() => closeChat(conversation.id)}>
          <X size={16} />
        </Button>
      </header>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        <MessageHistoryStatus loading={loading} failed={failed} empty={!messages.length} hasOlder={hasOlder} loadingOlder={loadingOlder} onLoadOlder={loadOlder} />
        {messages.map(msg => (
          <Message key={msg.id} message={msg} isCurrentUser={msg.sender_id === currentUser?.id} onForward={setForwardMsg} />
        ))}
        <div ref={messagesEndRef} />
      </div>

      <form onSubmit={handleSendMessage} className="p-2 border-t flex flex-col gap-2 bg-background">
        {draftUrl && !linkPreview && (
          <Button type="button" variant="outline" size="sm" className="w-fit" disabled={isFetchingPreview} onClick={addLinkPreview}>
            {isFetchingPreview ? t('Fetching link preview...') : t('Add link preview')}
          </Button>
        )}
        {linkPreview && !mediaFile && (
          <div className="relative p-2 border rounded-md bg-muted">
            <div className="flex gap-3">
              {linkPreview.image && <img src={linkPreview.image} className="w-20 h-20 object-cover rounded-md" />}
              <div className="flex-1 overflow-hidden">
                <p className="font-semibold truncate">{linkPreview.title}</p>
                <p className="text-sm text-muted-foreground line-clamp-2">{linkPreview.description}</p>
              </div>
            </div>
             <Button type="button" variant="ghost" size="icon" className="absolute -top-3 -right-3 h-6 w-6 rounded-full bg-background" onClick={clearLinkPreview}>
              <X size={12} />
            </Button>
          </div>
        )}
        {mediaPreview && (
          <div className="relative w-fit p-2 border rounded-md bg-muted">
            {mediaPreview === 'file' ? (
              <div className="flex items-center gap-2 text-sm">
                <Paperclip className="h-4 w-4" />
                <span className="max-w-48 truncate">{mediaFile?.name}</span>
              </div>
            ) : (
              <img src={mediaPreview} alt={t('Preview')} className="max-h-24 rounded" />
            )}
            <Button type="button" variant="ghost" size="icon" className="absolute -top-3 -right-3 h-6 w-6 rounded-full bg-background" onClick={removeMedia}>
              <X size={12} />
            </Button>
          </div>
        )}
        <div className="flex items-center gap-2">
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileSelect}
            className="hidden"
          />
          <Button type="button" variant="ghost" size="icon" aria-label={t('Attach a file')} onClick={() => fileInputRef.current?.click()}>
            <Paperclip className="h-4 w-4" />
          </Button>
          <Input
            value={newMessage}
            onChange={(e) => setNewMessage(e.target.value)}
            placeholder={t('Type a message...')}
            autoComplete="off"
          />
          <EmojiPicker placement="above" align="right" onSelect={(emoji) => setNewMessage((prev) => prev + emoji)} />
          <Button type="submit" size="icon" aria-label={t('Send message')}>
            <Send className="h-4 w-4" />
          </Button>
        </div>
      </form>
      {currentUser && (
        <ForwardDialog
          message={forwardMsg}
          currentUserId={currentUser.id}
          currentConversationId={conversation.id}
          onClose={() => setForwardMsg(null)}
        />
      )}
    </div>
  );
}