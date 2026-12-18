export interface PrankLevel {
  id: number;
  slug?: string;
  name: string;
  emblem?: string;
  tag?: string;
  tone?: string;
  color: string;
  color_dark?: string;
  sigil?: string;
  limit?: string;
  desc?: string;
  waiver?: string;
  allowed: string[];
  not_allowed: string[];
}

export interface CalendarItem {
  icon?: string;
  title: string;
  text: string;
}

export interface RuleSectionData {
  id: string;
  title: string;
  rules: string[];
}

export interface FaqItem {
  q: string;
  a: string;
}
