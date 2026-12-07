'use client';

import EntityCalendarBoard from '@/components/calendar/EntityCalendarBoard';

export default function EzkertzaBerriaCalendarPage() {
  return (
    <EntityCalendarBoard
      kind="catering"
      slug="restaurante-ezkertza-berria"
      canMutate={false}
    />
  );
}
