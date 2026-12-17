import { router } from 'expo-router';
import { Linking, Platform, StyleSheet, Text, View } from 'react-native';

import { AppButton } from '@/components/AppButton';
import { Card } from '@/components/Card';
import { MetricCard } from '@/components/MetricCard';
import { Screen } from '@/components/Screen';
import { SectionHeader } from '@/components/SectionHeader';
import { SignalBars } from '@/components/SignalBars';
import { StatusPill } from '@/components/StatusPill';
import { colors, spacing } from '@/constants/theme';
import { useAppState } from '@/state/AppProvider';
import { formatDateTime } from '@/utils/format';

export default function DashboardScreen() {
  const { latestVitals, baseline, sessions, sensors } = useAppState();
  const latestAssessment = sessions[0]?.assessment;
  const connectedSensors = sensors.filter((sensor) => sensor.status === 'connected').length;

  return (
    <Screen
      title="ScanIt"
      subtitle="Mätningar på telefonen och en separat demomiljö">
      <Card>
        <Text style={styles.heroTitle}>Mät med telefonen</Text>
        <Text style={styles.cardBody}>Ljudlabbet testar högtalare och mikrofon mot föremål. Välj rörelsemätning för en 60 sekunders registrering i webbläsaren.</Text>
        <AppButton label="Öppna ljudlabbet · 1.4.1" onPress={() => {
          const url = 'https://pilotens.github.io/scanit/acoustic-mvp.html?v=1.4.1';
          if (Platform.OS === 'web') {
            window.location.assign(new URL('acoustic-mvp.html?v=1.4.1', window.location.href).href);
          } else {
            void Linking.openURL(url);
          }
        }} />
        <AppButton label="Starta rörelsemätning" secondary onPress={() => router.push('/phone-sensors')} />
        <AppButton label="Mät andning med mikrofonen" secondary onPress={() => router.push('/breathing')} />
        <AppButton label="Mät puls med kameran" secondary onPress={() => router.push('/pulse')} />
        <Text style={styles.cardBody}>Experimentella funktioner. En mikrofonsignal ger ingen bild av kroppens inre.</Text>
      </Card>
      <Card style={styles.hero}>
        <View style={styles.heroHeader}>
          <View style={styles.heroCopy}>
            <Text style={styles.eyebrow}>SIMULERAD INDIKATION</Text>
            <Text style={styles.heroTitle}>{latestAssessment?.title ?? 'Ingen bedömning ännu'}</Text>
          </View>
          <StatusPill level={latestAssessment?.level ?? 'normal'} />
        </View>
        <SignalBars />
        <Text style={styles.heroBody}>
          {latestAssessment?.summary ?? 'Genomför en skanning för att skapa en första baslinje.'}
        </Text>
        <AppButton label="Demonstrera simulerad RF-skanning" secondary onPress={() => router.push('/scan')} />
        <AppButton label="Öppna Imaging Lab (simulering)" secondary onPress={() => router.push('/imaging')} />
      </Card>

      <SectionHeader title="Simulerade klockvärden (ej uppmätta)" detail={`Uppdaterad ${formatDateTime(latestVitals.timestamp)}`} />
      <View style={styles.metricsRow}>
        <MetricCard
          label="Puls"
          value={`${latestVitals.heartRateBpm}`}
          detail={`Baslinje ${baseline.restingHeartRateBpm} bpm`}
        />
        <MetricCard
          label="SpO₂"
          value={`${latestVitals.oxygenSaturationPercent}%`}
          detail={`Baslinje ${baseline.oxygenSaturationPercent}%`}
        />
      </View>
      <View style={styles.metricsRow}>
        <MetricCard
          label="HRV"
          value={`${latestVitals.hrvRmssdMs} ms`}
          detail={`Baslinje ${baseline.hrvRmssdMs} ms`}
        />
        <MetricCard
          label="Hudtemperatur"
          value={`${latestVitals.skinTemperatureCelsius.toFixed(1)}°`}
          detail={`Baslinje ${baseline.skinTemperatureCelsius.toFixed(1)}°`}
        />
      </View>

      <SectionHeader title="Demostatus (simulerade anslutningar)" />
      <Card>
        <View style={styles.statusRow}>
          <View>
            <Text style={styles.cardTitle}>{connectedSensors} av {sensors.length} moduler anslutna</Text>
            <Text style={styles.cardBody}>Klocka, telefon och RF-scanner arbetar som separata datakällor.</Text>
          </View>
          <StatusPill level="normal" label="Demo" />
        </View>
      </Card>

      <Card muted>
        <Text style={styles.warningTitle}>Forskningsprototyp</Text>
        <Text style={styles.warningBody}>
          Klockvärden och RF-skanning är simulerade. Appen diagnostiserar eller utesluter inte hjärtinfarkt och får inte försena kontakt med vården.
        </Text>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { backgroundColor: '#E8F5F1' },
  heroHeader: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md },
  heroCopy: { flex: 1, gap: spacing.xs },
  eyebrow: { color: colors.primary, fontSize: 11, fontWeight: '800', letterSpacing: 1.1 },
  heroTitle: { color: colors.ink, fontSize: 21, fontWeight: '700', lineHeight: 27 },
  heroBody: { color: colors.inkMuted, fontSize: 14, lineHeight: 21 },
  metricsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  statusRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: spacing.md },
  cardTitle: { color: colors.ink, fontSize: 16, fontWeight: '700' },
  cardBody: { color: colors.inkMuted, fontSize: 13, lineHeight: 19, marginTop: spacing.xs, maxWidth: 260 },
  warningTitle: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  warningBody: { color: colors.inkMuted, fontSize: 13, lineHeight: 19 },
});
