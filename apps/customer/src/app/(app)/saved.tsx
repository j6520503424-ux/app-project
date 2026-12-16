import { Screen, useMarket } from '@matgim/core';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Empty, Segment, ShopRow } from '@/features/parts';

/** 찜한 가게 / 최근 본 가게 */
export default function Saved() {
  const p = useLocalSearchParams<{ tab?: 'like' | 'recent' }>();
  const { likes, recent, shopOf } = useMarket();
  const [tab, setTab] = useState<'like' | 'recent'>(p.tab === 'recent' ? 'recent' : 'like');
  const ids = tab === 'like' ? likes : recent;
  const list = ids.map((id) => shopOf(id)).filter((m) => !!m);
  return (
    <Screen onBack={() => router.back()} title="내 가게">
      <Segment
        items={[
          { value: 'like', label: `찜한 가게 ${likes.length}` },
          { value: 'recent', label: `최근 본 가게 ${recent.length}` },
        ]}
        value={tab}
        onChange={setTab}
      />
      {list.length ? (
        <View style={{ gap: 10 }}>
          {list.map((m) => (
            <ShopRow key={m.shop.id} m={m} />
          ))}
        </View>
      ) : (
        <Empty
          icon={tab === 'like' ? 'heart-outline' : 'time-outline'}
          title={tab === 'like' ? '찜한 가게가 없어요' : '최근 본 가게가 없어요'}
          sub={tab === 'like' ? '가게 화면 오른쪽 위 하트를 누르면 여기에 모여요.' : '가게를 둘러보면 여기에 남아요.'}
        />
      )}
    </Screen>
  );
}
