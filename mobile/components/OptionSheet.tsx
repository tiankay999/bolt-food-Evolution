import Ionicons from '@expo/vector-icons/Ionicons';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, radius, spacing } from '@/theme/tokens';
import type { IconName } from './Button';

export interface SheetOption {
  key: string;
  title: string;
  subtitle?: string;
  icon?: IconName;
}

interface OptionSheetProps {
  visible: boolean;
  title: string;
  options: SheetOption[];
  selectedKey?: string;
  onSelect: (key: string) => void;
  onClose: () => void;
  /** Shown under the options, e.g. "Add new addresses in Profile". */
  footnote?: string;
}

/** Bottom sheet with a list of choices (addresses, payment methods). */
export function OptionSheet({ visible, title, options, selectedKey, onSelect, onClose, footnote }: OptionSheetProps) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" />
      <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, spacing.lg) }]}>
        <View style={styles.handle} />
        <Text style={styles.title}>{title}</Text>
        {options.map((o) => {
          const selected = o.key === selectedKey;
          return (
            <Pressable
              key={o.key}
              onPress={() => {
                onSelect(o.key);
                onClose();
              }}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              style={({ pressed }) => [styles.option, selected && styles.selected, pressed && { opacity: 0.8 }]}>
              {o.icon && <Ionicons name={o.icon} size={20} color={colors.text} />}
              <View style={styles.optionText}>
                <Text style={styles.optionTitle}>{o.title}</Text>
                {!!o.subtitle && <Text style={styles.optionSubtitle}>{o.subtitle}</Text>}
              </View>
              <Ionicons
                name={selected ? 'radio-button-on' : 'radio-button-off'}
                size={22}
                color={selected ? colors.green : colors.textMuted}
              />
            </Pressable>
          );
        })}
        {!!footnote && <Text style={styles.footnote}>{footnote}</Text>}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)' },
  sheet: {
    backgroundColor: colors.card,
    borderTopLeftRadius: radius.card * 1.5,
    borderTopRightRadius: radius.card * 1.5,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.textMuted,
    marginBottom: spacing.sm,
  },
  title: { color: colors.text, fontSize: 18, fontWeight: '700', marginBottom: spacing.xs },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.card,
    backgroundColor: colors.elevated,
    borderWidth: 1,
    borderColor: colors.elevated,
  },
  selected: { borderColor: colors.green },
  optionText: { flex: 1, gap: 2 },
  optionTitle: { color: colors.text, fontSize: 16, fontWeight: '500' },
  optionSubtitle: { color: colors.textSecondary, fontSize: 13 },
  footnote: { color: colors.textMuted, fontSize: 13, textAlign: 'center', marginTop: spacing.xs },
});
