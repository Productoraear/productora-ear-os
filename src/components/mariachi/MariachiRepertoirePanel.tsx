'use client';

import React, { useState } from 'react';
import MariachiRepertoireSelector from './MariachiRepertoireSelector';

export function MariachiRepertoirePanel(): React.JSX.Element {
  const [selectedSongIds, setSelectedSongIds] = useState<string[]>(['1', '2', '3', '4', '5']);

  const handleToggleSong = (songId: string): void => {
    setSelectedSongIds((prev) =>
      prev.includes(songId) ? prev.filter((id) => id !== songId) : [...prev, songId],
    );
  };

  return (
    <MariachiRepertoireSelector
      selectedSongIds={selectedSongIds}
      maxSelectable={18}
      onToggleSong={handleToggleSong}
    />
  );
}
