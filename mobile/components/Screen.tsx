import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { colors, spacing } from '@/theme/tokens';
import { AppText } from './AppText';

interface ScreenProps {
  children: React.ReactNode;
  title?: string;
  /** Scrollable content (default). Set false for screens that manage their own list. */
  scroll?: boolean;
  /** Tab screens already sit above the tab bar, so they skip the bottom edge. */
  edges?: Edge[];
  contentStyle?: StyleProp<ViewStyle>;
}

/** Black safe-area page with 16 px side padding and optional large title. */
export function Screen({ children, title, scroll = true, edges = ['top', 'left', 'right'], contentStyle }: ScreenProps) {
  const body = (
    <>
      {title && <AppText variant="title" style={styles.title}>{title}</AppText>}
      {children}
    </>
  );

  return (
    <SafeAreaView style={styles.safe} edges={edges}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {scroll ? (
          <ScrollView
            style={styles.flex}
            contentContainerStyle={[styles.content, contentStyle]}
            keyboardShouldPersistTaps="handled">
            {body}
          </ScrollView>
        ) : (
          <View style={[styles.flex, styles.content, contentStyle]}>{body}</View>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1 },
  content: { padding: spacing.lg, gap: spacing.lg },
  title: { marginTop: spacing.sm },
});
