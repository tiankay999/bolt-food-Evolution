import { useLocalSearchParams } from 'expo-router';

import { ChatScreen } from '@/components/ChatScreen';

/** Courier ↔ customer chat: /courier/chat/[id]?title=… */
export default function Chat() {
  const { id, title } = useLocalSearchParams<{ id: string; title?: string }>();
  return <ChatScreen id={id} thread="courier" title={title || 'Chat'} myRole="courier" />;
}
