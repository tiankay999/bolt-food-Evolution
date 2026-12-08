import { useLocalSearchParams } from 'expo-router';

import { ChatScreen } from '@/components/ChatScreen';

/** Restaurant ↔ customer chat: /restaurant/chat/[id]?title=… */
export default function Chat() {
  const { id, title } = useLocalSearchParams<{ id: string; title?: string }>();
  return <ChatScreen id={id} thread="restaurant" title={title || 'Chat'} myRole="restaurant" />;
}
