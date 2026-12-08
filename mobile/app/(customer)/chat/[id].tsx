import { useLocalSearchParams } from 'expo-router';

import { ChatScreen } from '@/components/ChatScreen';

/** /chat/[id]?thread=restaurant|courier&title=… */
export default function Chat() {
  const { id, thread, title } = useLocalSearchParams<{ id: string; thread?: string; title?: string }>();
  return <ChatScreen id={id} thread={thread === 'courier' ? 'courier' : 'restaurant'} title={title || 'Chat'} myRole="customer" />;
}
