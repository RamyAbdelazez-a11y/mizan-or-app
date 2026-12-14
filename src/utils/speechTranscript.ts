import { Lang } from './i18n';

export function mergeSpeechTranscript(
  baseText: string,
  finalTranscript: string,
  interimTranscript: string
): string {
  const cleanBase = baseText.trimEnd();
  const combinedSpeech = [finalTranscript.trim(), interimTranscript.trim()]
    .filter(Boolean)
    .join(' ')
    .trim();

  if (!combinedSpeech) {
    return baseText;
  }
  if (!cleanBase) {
    return combinedSpeech;
  }
  return `${cleanBase} ${combinedSpeech}`;
}

export function mapSpeechErrorToMessage(
  errorCode: string,
  lang: Lang
): string {
  const isAr = lang === 'ar';
  switch (errorCode) {
    case 'unsupported':
      return isAr
        ? 'المتصفح مش بيدعم التسجيل الصوتي — تقدر تكتب مشكلتك هنا عادي.'
        : 'Voice input is not supported in this browser — please type your problem instead.';
    case 'not-allowed':
    case 'service-not-allowed':
      return isAr
        ? 'محتاجين إذن المايكروفون علشان نسجّل صوتك — اسمح بالمايك أو اكتب هنا.'
        : 'Microphone permission was blocked — allow mic access or type instead.';
    case 'audio-capture':
      return isAr
        ? 'مفيش مايكروفون متصل حالياً — تقدر تكتب مشكلتك هنا عادي.'
        : 'No microphone was detected — please type your problem instead.';
    case 'no-speech':
      return isAr
        ? 'مسمعناش صوت واضح، جرّب تتكلم تاني بصوت أوضح.'
        : 'No speech detected. Try speaking closer to the microphone.';
    default:
      return isAr
        ? 'حصلت مشكلة في المايكروفون — تقدر تكتب مشكلتك هنا عادي.'
        : 'Voice capture had an issue — please type your problem instead.';
  }
}
