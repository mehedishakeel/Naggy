import { useSettings } from '../context/SettingsContext';
import { Language, t as translate, translations } from '../utils/i18n';

export const useTranslation = () => {
  const { settings } = useSettings();
  const lang: Language = settings.language === 'bn' ? 'bn' : 'en';
  return {
    lang,
    t: (key: keyof typeof translations.en) => translate(key, lang),
  };
};
