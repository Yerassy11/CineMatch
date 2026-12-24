import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import en from './locales/en.json' with { type: 'json' }
import kk from './locales/kk.json' with { type: 'json' }
import ru from './locales/ru.json' with { type: 'json' }

export const labels = { kk: 'KZ', ru: 'RU', en: 'EN' }
export const languages = Object.keys(labels)
export function savedLanguage() {
  const value = globalThis.localStorage?.getItem?.('lang')
  return languages.includes(value) ? value : undefined
}

i18n.use(initReactI18next).init({
  resources: {
    kk: { translation: kk },
    en: { translation: en },
    ru: { translation: ru },
  },
  supportedLngs: languages,
  lng: savedLanguage() || 'ru',
  fallbackLng: 'ru',
  interpolation: { escapeValue: false },
})

export default i18n
