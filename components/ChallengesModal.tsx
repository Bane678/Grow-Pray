import React, { memo, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Challenge, ChallengeId, getTimeUntilReset, getTimeUntilMidnight } from '../hooks/useChallenges';
import { Card, CardHeading, Coin, GoldButton, PageTitle, Ring, themed, PAGE_END, usePalette, type IconName } from './pages/kit';

interface ChallengesPageProps {
  visible: boolean;
  coins: number;
  challenges: Challenge[];
  onClaimReward: (challengeId: ChallengeId) => void;
}

// How each one looks, what is left to do before it starts, and what it counts.
const LOOK: Record<ChallengeId, { icon: IconName; todo: string; counts: string; done: string }> = {
  fajrToday: { icon: 'weather-sunset-up', todo: 'Pray Fajr today', counts: 'prayers', done: 'Fajr prayed' },
  allFiveToday: { icon: 'hands-pray', todo: 'Pray all 5 today', counts: 'prayers', done: 'All 5 prayed' },
  onTimeToday: { icon: 'clock-outline', todo: 'Pray 3 on time', counts: 'on time', done: '3 on time' },
  plantToday: { icon: 'sprout', todo: 'Plant a tree today', counts: 'trees', done: 'Tree planted' },
  perfectWeek: { icon: 'star-outline', todo: 'Pray all 35 this week', counts: 'prayers', done: 'All 35 prayed' },
  dawnWarrior: { icon: 'weather-sunset-up', todo: 'Pray Fajr all 7 days', counts: 'Fajr prayers', done: 'All 7 Fajr prayed' },
  onTimeMaster: { icon: 'clock-outline', todo: 'Pray 25 on time', counts: 'prayers on time', done: '25 on time' },
  treePlanter: { icon: 'tree', todo: 'Plant 3 trees', counts: 'trees', done: '3 trees planted' },
};

const many = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'} left`;
const dayLeft = () => {
  const { hours, minutes } = getTimeUntilMidnight();
  return hours > 0 ? many(hours, 'hour') : many(minutes, 'minute');
};
const weekLeft = () => {
  const { days, hours, minutes } = getTimeUntilReset();
  return days > 0 ? many(days, 'day') : hours > 0 ? many(hours, 'hour') : many(minutes, 'minute');
};

export const ChallengesModal = memo(function ChallengesModal({ visible, coins, challenges, onClaimReward }: ChallengesPageProps) {
  const s = useStyles();
  const [left, setLeft] = useState(() => ({ day: dayLeft(), week: weekLeft() }));
  useEffect(() => {
    if (!visible) return;
    const read = () => setLeft({ day: dayLeft(), week: weekLeft() });
    read();
    const timer = setInterval(read, 60000);
    return () => clearInterval(timer);
  }, [visible]);

  const daily = challenges.filter(c => c.type === 'daily');
  const weekly = challenges.filter(c => c.type === 'weekly');

  return (
    <View style={{ flex: 1 }}>
      <PageTitle coins={coins}>Challenges</PageTitle>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: PAGE_END }}>
        <Card>
          <CardHeading note={left.day}>Today</CardHeading>
          <View style={s.grid}>
            {daily.map(c => <Today key={c.id} challenge={c} onClaim={onClaimReward} />)}
          </View>
        </Card>
        <Card style={{ paddingBottom: 6 }}>
          <CardHeading note={left.week}>This week</CardHeading>
          {weekly.map((c, i) => <Week key={c.id} challenge={c} onClaim={onClaimReward} first={i === 0} />)}
        </Card>
      </ScrollView>
    </View>
  );
});

function read(c: Challenge) {
  const progress = Math.min(c.progress, c.target);
  const complete = progress >= c.target;
  const look = LOOK[c.id];
  const status = complete ? look.done : progress === 0 ? look.todo : `${progress} of ${c.target} ${look.counts}`;
  return { share: progress / c.target, complete, look, status };
}

function Reward({ challenge, complete, onClaim }: { challenge: Challenge; complete: boolean; onClaim: (id: ChallengeId) => void }) {
  const s = useStyles();
  if (challenge.claimed) return <Text style={s.collected}>Collected</Text>;
  if (complete) {
    return (
      <GoldButton
        small
        label={`Collect ${challenge.reward} coins for ${challenge.title}`}
        onPress={() => {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          onClaim(challenge.id);
        }}
      >
        Collect<Coin />{String(challenge.reward)}
      </GoldButton>
    );
  }
  return (
    <View style={s.reward} accessible accessibilityLabel={`Worth ${challenge.reward} coins`}>
      <Coin /><Text style={s.rewardText}>{challenge.reward}</Text>
    </View>
  );
}

const Today = memo(function Today({ challenge, onClaim }: { challenge: Challenge; onClaim: (id: ChallengeId) => void }) {
  const s = useStyles();
  const p = usePalette();
  const { share, complete, look, status } = read(challenge);
  return (
    <View style={s.today}>
      <Ring size={70} stroke={6} progress={share}>
        <MaterialCommunityIcons name={complete ? 'check' : look.icon} size={30} color={p.accent} />
      </Ring>
      <Text style={s.todayName}>{challenge.title}</Text>
      <Text style={s.todayStatus}>{status}</Text>
      <View style={s.todayReward}><Reward challenge={challenge} complete={complete} onClaim={onClaim} /></View>
    </View>
  );
});

const Week = memo(function Week({ challenge, onClaim, first }: { challenge: Challenge; onClaim: (id: ChallengeId) => void; first: boolean }) {
  const s = useStyles();
  const p = usePalette();
  const { share, complete, look, status } = read(challenge);
  return (
    <View style={[s.week, !first && s.line]}>
      <Ring size={44} stroke={4} progress={share}>
        <MaterialCommunityIcons name={complete ? 'check' : look.icon} size={20} color={p.accent} />
      </Ring>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={s.weekName}>{challenge.title}</Text>
        <Text style={s.weekStatus}>{status}</Text>
      </View>
      <Reward challenge={challenge} complete={complete} onClaim={onClaim} />
    </View>
  );
});

const useStyles = themed((p) => StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 18, paddingTop: 8 },
  today: { width: '50%', alignItems: 'center', paddingHorizontal: 4 },
  todayName: { fontSize: 16, fontWeight: '600', color: p.ink, marginTop: 8, textAlign: 'center' },
  todayStatus: { fontSize: 14.5, color: p.dim, marginTop: 1, textAlign: 'center' },
  todayReward: { minHeight: 38, marginTop: 6, justifyContent: 'center' },
  week: { minHeight: 67, paddingVertical: 10, paddingHorizontal: 4, flexDirection: 'row', alignItems: 'center', gap: 14 },
  line: { borderTopWidth: 1, borderTopColor: p.line },
  weekName: { fontSize: 16.5, fontWeight: '600', color: p.ink },
  weekStatus: { fontSize: 14.5, color: p.dim, marginTop: 1 },
  reward: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  rewardText: { fontSize: 16, fontWeight: '700', color: p.isDay ? p.ink : p.gold },
  collected: { fontSize: 14.5, fontWeight: '600', color: p.dim },
}));
