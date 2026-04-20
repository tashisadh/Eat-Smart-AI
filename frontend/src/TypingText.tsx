import { useEffect, useRef, useState } from 'react';
import { Text, TextProps } from 'react-native';

type Props = TextProps & {
  text: string;
  speedMs?: number; // ms per character
  startDelayMs?: number;
  onDone?: () => void;
};

export default function TypingText({ text, speedMs = 18, startDelayMs = 0, onDone, ...rest }: Props) {
  const [visible, setVisible] = useState('');
  const iRef = useRef(0);
  const timerRef = useRef<any>(null);

  useEffect(() => {
    setVisible('');
    iRef.current = 0;
    if (timerRef.current) clearInterval(timerRef.current);

    const start = setTimeout(() => {
      timerRef.current = setInterval(() => {
        iRef.current += 1;
        if (iRef.current >= text.length) {
          setVisible(text);
          clearInterval(timerRef.current);
          onDone?.();
        } else {
          setVisible(text.slice(0, iRef.current));
        }
      }, speedMs);
    }, startDelayMs);

    return () => {
      clearTimeout(start);
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [text, speedMs, startDelayMs]);

  return <Text {...rest}>{visible}</Text>;
}
