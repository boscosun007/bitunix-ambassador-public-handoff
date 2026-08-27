export const contactMethods = ["Telegram", "WhatsApp", "LINE", "Facebook"] as const;
export type ContactMethod = (typeof contactMethods)[number];

export const accountTypes = ["我是 KOL / Bitunix 合作伙伴", "我是普通用户"] as const;
export type AccountType = (typeof accountTypes)[number];

export type ApplicationSubmission = {
  fullName: string;
  uid: string;
  email: string;
  market: string;
  latamCountry: string;
  city: string;
  language: string;
  contactMethod: ContactMethod | "";
  contact: string;
  accountType: AccountType;
  communitySize: string;
  monthlyInvites: string;
  introduction: string;
  methods: string[];
  channels: string[];
  referralPreference: string;
  referralAcknowledged: boolean;
  privacyConsent: boolean;
  ruleConsent: boolean;
};
