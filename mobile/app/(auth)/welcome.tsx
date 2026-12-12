import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors, radius, spacing } from '@/theme/tokens';

const PHOTOS = {
  jollof: require('@/assets/images/onboarding/jollof.jpg'),
  pizza: require('@/assets/images/onboarding/pizza.jpg'),
  shawarma: require('@/assets/images/onboarding/shawarma.jpg'),
  kelewele: require('@/assets/images/onboarding/kelewele.jpg'),
};

/** First screen for signed-out users: brand, hero food, and the way in. */
export default function WelcomeScreen() {
  return (
    <View style={styles.root}>
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <View style={styles.brandBlock}>
          <Text style={styles.wordmark} accessibilityRole="header">
            Evolt
          </Text>
          <Text style={styles.tagline}>Food from Accra’s favourite kitchens,{'\n'}delivered the fair way.</Text>
        </View>

        <View style={styles.hero} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <View style={[styles.blob, styles.blobBack]} />
          <Plate source={PHOTOS.jollof} size={236} style={styles.main} />
          <Plate source={PHOTOS.pizza} size={128} style={styles.topRight} />
          <Plate source={PHOTOS.shawarma} size={112} style={styles.left} />
          <Plate source={PHOTOS.kelewele} size={92} style={styles.bottomRight} />
          <View style={[styles.dot, { top: 40, left: 52 }]} />
          <View style={[styles.dot, styles.dotSmall, { bottom: 56, left: 120 }]} />
          <View style={[styles.dot, styles.dotSmall, { top: 12, right: 150 }]} />
        </View>

        <View style={styles.actions}>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/register')}
            style={({ pressed }) => [styles.primary, pressed && styles.pressed]}>
            <Text style={styles.primaryText}>Get started</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/login')}
            style={({ pressed }) => [styles.secondary, pressed && styles.pressed]}>
            <Text style={styles.secondaryText}>I already have an account</Text>
          </Pressable>
          <Text style={styles.footnote}>Student project for DCIT 321 · University of Ghana</Text>
        </View>
      </SafeAreaView>
    </View>
  );
}

function Plate({ source, size, style }: { source: number; size: number; style: object }) {
  return (
    <View style={[styles.plate, { width: size, height: size, borderRadius: size / 2 }, style]}>
      <Image source={source} style={{ width: size - 10, height: size - 10, borderRadius: (size - 10) / 2 }} contentFit="cover" />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.brand },
  safe: { flex: 1, paddingHorizontal: spacing.xl },
  brandBlock: { alignItems: 'center', marginTop: spacing.xxl, gap: spacing.md },
  wordmark: { color: '#FFFFFF', fontSize: 64, fontWeight: '800', letterSpacing: -2 },
  tagline: { color: '#FFFFFFD9', fontSize: 16, lineHeight: 22, textAlign: 'center', fontWeight: '500' },

  hero: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  blob: { position: 'absolute', backgroundColor: '#FFFFFF1F' },
  blobBack: { width: 320, height: 320, borderRadius: 160 },
  plate: {
    position: 'absolute',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
    elevation: 10,
  },
  main: {},
  topRight: { top: '12%', right: 0 },
  left: { bottom: '14%', left: 0 },
  bottomRight: { bottom: '8%', right: 24 },
  dot: { position: 'absolute', width: 14, height: 14, borderRadius: 7, backgroundColor: '#FFFFFF59' },
  dotSmall: { width: 8, height: 8, borderRadius: 4 },

  actions: { gap: spacing.md, paddingBottom: spacing.lg },
  primary: {
    height: 56,
    borderRadius: radius.button,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryText: { color: colors.bg, fontSize: 17, fontWeight: '700' },
  secondary: {
    height: 56,
    borderRadius: radius.button,
    borderWidth: 1.5,
    borderColor: '#FFFFFF99',
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryText: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
  pressed: { opacity: 0.85 },
  footnote: { color: '#FFFFFFB3', fontSize: 12, textAlign: 'center', marginTop: spacing.xs },
});
