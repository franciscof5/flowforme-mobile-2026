import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';

import { colors } from '@/constants/theme';

/**
 * Camera temporarily disabled: on this device the camera is blocked by a system
 * policy and mounting it crashes the app (which also killed background sync).
 * The implementation lives in `src/camera/CameraScreen.tsx`; re-enable by
 * rendering it from this route again.
 */
export default function CameraRoute() {
  return (
    <View style={styles.container}>
      <View style={styles.iconWrap}>
        <Ionicons name="videocam-off-outline" size={34} color={colors.textFaint} />
      </View>
      <Text style={styles.title}>Câmera desativada</Text>
      <Text style={styles.subtitle}>
        A gravação está temporariamente desligada. O backup do DCIM e a
        sincronização continuam funcionando.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    padding: 32,
    backgroundColor: colors.background,
  },
  iconWrap: {
    width: 72,
    height: 72,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceAlt,
    marginBottom: 8,
  },
  title: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '700',
  },
  subtitle: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
  },
});
