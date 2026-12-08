import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet } from 'react-native';

import { useAuth } from '@/store/auth';
import { colors } from '@/theme/tokens';
import { confirm } from '@/utils/confirm';

/** Round sign-out button for the staff screens' headers. */
export function SignOutButton() {
  const signOut = useAuth((s) => s.signOut);
  return (
    <Pressable
      onPress={async () => {
        if (await confirm('Sign out?', 'You can sign back in with the demo buttons.', 'Sign out', true)) await signOut();
      }}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel="Sign out"
      style={({ pressed }) => [styles.btn, pressed && { opacity: 0.7 }]}>
      <Ionicons name="log-out-outline" size={20} color={colors.text} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
});
