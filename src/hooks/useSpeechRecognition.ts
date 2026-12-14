import { useCallback, useEffect, useRef, useState } from 'react';
import { Lang } from '../utils/i18n';
import {
  mapSpeechErrorToMessage,
  mergeSpeechTranscript,
} from '../utils/speechTranscript';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

export interface SpeechRecognitionInstanceLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort?: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstanceLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

interface UseSpeechRecognitionOptions {
  lang: Lang;
  onTranscriptUpdate: (nextText: string) => void;
}

export function useSpeechRecognition({
  lang,
  onTranscriptUpdate,
}: UseSpeechRecognitionOptions) {
  const [isListening, setIsListening] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionInstanceLike | null>(null);
  const baseTextRef = useRef<string>('');
  const finalChunkRef = useRef<string>('');
  const onUpdateRef = useRef(onTranscriptUpdate);
  const langRef = useRef(lang);

  const stopListening = useCallback(() => {
    const rec = recognitionRef.current;
    recognitionRef.current = null;
    setIsListening(false);
    if (rec) {
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      try {
        rec.stop();
      } catch {
        // Ignore stop errors when recognition already ended
      }
    }
  }, []);

  useEffect(() => {
    onUpdateRef.current = onTranscriptUpdate;
  }, [onTranscriptUpdate]);

  useEffect(() => {
    langRef.current = lang;
    stopListening();
  }, [lang, stopListening]);

  useEffect(() => {
    return () => {
      stopListening();
    };
  }, [stopListening]);

  const startListening = useCallback((initialText: string) => {
    setMicError(null);
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setMicError(mapSpeechErrorToMessage('unsupported', langRef.current));
      setIsListening(false);
      return;
    }

    stopListening();

    baseTextRef.current = initialText;
    finalChunkRef.current = '';

    try {
      const recognition = new Ctor();
      recognition.lang = langRef.current === 'ar' ? 'ar-EG' : 'en-US';
      recognition.continuous = true;
      recognition.interimResults = true;

      recognition.onresult = (event: SpeechRecognitionEventLike) => {
        let finalText = '';
        let interimText = '';

        for (let i = 0; i < event.results.length; i += 1) {
          const result = event.results[i];
          const spoken = result[0]?.transcript ?? '';
          if (result.isFinal) {
            finalText = [finalText.trim(), spoken.trim()]
              .filter(Boolean)
              .join(' ');
          } else {
            interimText = [interimText.trim(), spoken.trim()]
              .filter(Boolean)
              .join(' ');
          }
        }

        finalChunkRef.current = finalText;
        const merged = mergeSpeechTranscript(
          baseTextRef.current,
          finalText,
          interimText
        );
        onUpdateRef.current(merged);
      };

      recognition.onerror = (event: SpeechRecognitionErrorEventLike) => {
        setMicError(mapSpeechErrorToMessage(event.error, langRef.current));
        recognitionRef.current = null;
        setIsListening(false);
      };

      recognition.onend = () => {
        recognitionRef.current = null;
        setIsListening(false);
      };

      recognitionRef.current = recognition;
      setIsListening(true);
      recognition.start();
    } catch {
      recognitionRef.current = null;
      setIsListening(false);
      setMicError(mapSpeechErrorToMessage('unsupported', langRef.current));
    }
  }, [stopListening]);

  const toggleListening = useCallback(
    (currentText: string) => {
      if (isListening) {
        stopListening();
      } else {
        startListening(currentText);
      }
    },
    [isListening, startListening, stopListening]
  );

  const clearMicError = useCallback(() => {
    setMicError(null);
  }, []);

  return {
    isListening,
    micError,
    isSupported: getSpeechRecognitionCtor() !== null,
    startListening,
    stopListening,
    toggleListening,
    clearMicError,
  };
}
