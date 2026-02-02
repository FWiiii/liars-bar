import { motion } from 'framer-motion';

import type { Card } from '../types/game';

interface CardProps {
  card: Card;
  isPlayable: boolean;
  onPlay: (cardId: string) => void;
}

export const CardComponent: React.FC<CardProps> = ({ card, isPlayable, onPlay }) => {
  const handleClick = () => {
    if (isPlayable) {
      onPlay(card.id);
    }
  };

  return (
    <motion.div
      className={`card ${isPlayable ? 'playable' : ''}`}
      whileHover={isPlayable ? { scale: 1.1, y: -10 } : {}}
      whileTap={isPlayable ? { scale: 0.95 } : {}}
      onClick={handleClick}
      role="button"
      tabIndex={isPlayable ? 0 : -1}
      aria-disabled={!isPlayable}
    >
      {card.isFaceUp ? (
        <div className="card-face">
          <span className="card-type">{card.type}</span>
        </div>
      ) : (
        <div className="card-back" />
      )}
    </motion.div>
  );
};
