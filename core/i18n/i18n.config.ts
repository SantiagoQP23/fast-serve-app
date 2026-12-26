import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import * as Localization from 'expo-localization';

// Import translation files
import enCommon from '../../locales/en/common.json';
import enAuth from '../../locales/en/auth.json';
import enOrders from '../../locales/en/orders.json';
import enTables from '../../locales/en/tables.json';
import enMenu from '../../locales/en/menu.json';
import enBills from '../../locales/en/bills.json';
import enValidations from '../../locales/en/validations.json';
import enErrors from '../../locales/en/errors.json';
import enReports from '../../locales/en/reports.json';
import enOfflineData from '../../locales/en/offlineData.json';
import enPrinters from '../../locales/en/printers.json';
import enProductionAreas from '../../locales/en/productionAreas.json';
import enMenuManagement from '../../locales/en/menuManagement.json';
import enPaymentMethods from '../../locales/en/paymentMethods.json';
import enInventory from '../../locales/en/inventory.json';
import enOnboarding from '../../locales/en/onboarding.json';
import enTasks from '../../locales/en/tasks.json';

import esCommon from '../../locales/es/common.json';
import esAuth from '../../locales/es/auth.json';
import esOrders from '../../locales/es/orders.json';
import esTables from '../../locales/es/tables.json';
import esMenu from '../../locales/es/menu.json';
import esBills from '../../locales/es/bills.json';
import esValidations from '../../locales/es/validations.json';
import esErrors from '../../locales/es/errors.json';
import esReports from '../../locales/es/reports.json';
import esOfflineData from '../../locales/es/offlineData.json';
import esPrinters from '../../locales/es/printers.json';
import esProductionAreas from '../../locales/es/productionAreas.json';
import esMenuManagement from '../../locales/es/menuManagement.json';
import esPaymentMethods from '../../locales/es/paymentMethods.json';
import esInventory from '../../locales/es/inventory.json';
import esOnboarding from '../../locales/es/onboarding.json';
import esTasks from '../../locales/es/tasks.json';

// Define available languages
export const AVAILABLE_LANGUAGES = {
  en: 'English',
  es: 'Español',
} as const;

export type LanguageCode = keyof typeof AVAILABLE_LANGUAGES;

// Get device locale (fallback to Spanish as per requirements)
const getDeviceLanguage = (): LanguageCode => {
  const deviceLocale = Localization.getLocales()[0]?.languageCode;
  // Check if device language is one of our supported languages
  if (deviceLocale && deviceLocale in AVAILABLE_LANGUAGES) {
    return deviceLocale as LanguageCode;
  }
  // Default to Spanish as per requirements
  return 'es';
};

// Configure i18next
i18n
  .use(initReactI18next)
  .init({
    // Default language is Spanish as per requirements
    lng: 'es',
    fallbackLng: false, // No fallback as per requirements
    debug: __DEV__,
    
    // Namespaces
    ns: ['common', 'auth', 'orders', 'tables', 'menu', 'bills', 'validations', 'errors', 'reports', 'offlineData', 'printers', 'productionAreas', 'menuManagement', 'paymentMethods', 'inventory', 'onboarding', 'tasks'],
    defaultNS: 'common',
    
    interpolation: {
      escapeValue: false, // React already escapes values
    },
    
    resources: {
      en: {
        common: enCommon,
        auth: enAuth,
        orders: enOrders,
        tables: enTables,
        menu: enMenu,
        bills: enBills,
        validations: enValidations,
        errors: enErrors,
        reports: enReports,
        offlineData: enOfflineData,
        printers: enPrinters,
        productionAreas: enProductionAreas,
        menuManagement: enMenuManagement,
        paymentMethods: enPaymentMethods,
        inventory: enInventory,
        onboarding: enOnboarding,
        tasks: enTasks,
      },
      es: {
        common: esCommon,
        auth: esAuth,
        orders: esOrders,
        tables: esTables,
        menu: esMenu,
        bills: esBills,
        validations: esValidations,
        errors: esErrors,
        reports: esReports,
        offlineData: esOfflineData,
        printers: esPrinters,
        productionAreas: esProductionAreas,
        menuManagement: esMenuManagement,
        paymentMethods: esPaymentMethods,
        inventory: esInventory,
        onboarding: esOnboarding,
        tasks: esTasks,
      },
    },
    
    react: {
      useSuspense: false,
    },
  });

export default i18n;
