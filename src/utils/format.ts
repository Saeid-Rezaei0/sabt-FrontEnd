import DateObject from "react-date-object";
import persian from "react-date-object/calendars/persian";
import persian_fa from "react-date-object/locales/persian_fa";
import gregorian from "react-date-object/calendars/gregorian";
import gregorian_en from "react-date-object/locales/gregorian_en";

const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
const ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";
export const API_DATE_FORMAT = "YYYY-MM-DD";

export const toLatinDigits = (value: unknown): string =>
  String(value ?? "")
    .replace(/[۰-۹]/g, (digit) => String(PERSIAN_DIGITS.indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String(ARABIC_DIGITS.indexOf(digit)));

export const toPersianDigits = (value: unknown): string => String(value ?? "").replace(/\d/g, (digit) => PERSIAN_DIGITS[Number(digit)]);

// فقط رقم‌ها (موبایل، کد ملی)
export const onlyDigits = (value: unknown): string => toLatinDigits(value).replace(/\D/g, "");

const groupThousands = (integerPart: string) => integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, ",");

// ورودی عددی کاربر → رشته‌ی عددی خالص ("۱۲٬۵۰۰٫۵" → "12500.5")؛ maxFraction رقم اعشار نگه داشته می‌شود.
export function parseNumberInput(text: unknown, maxFraction = 3): string {
  const cleaned = toLatinDigits(text).replace(/[٫/]/g, ".").replace(/[^\d.]/g, "");
  const [integerPart, ...rest] = cleaned.split(".");
  return rest.length ? `${integerPart}.${rest.join("").slice(0, maxFraction)}` : integerPart;
}

// مقدار خام → نمایش داخل فیلد با جداکننده‌ی هزارگان ("45000.00" → "45,000")
export function formatNumberInput(value: unknown, maxFraction = 3): string {
  const raw = parseNumberInput(value, maxFraction);
  if (!raw) return "";
  const [integerPart, fraction] = raw.split(".");
  const grouped = groupThousands(integerPart.replace(/^0+(?=\d)/, ""));
  if (fraction === undefined) return grouped;
  return /^0*$/.test(fraction) && !String(value).endsWith(".") ? grouped : `${grouped}.${fraction}`;
}

// نمایش عدد: "1250.5" → "۱٬۲۵۰٫۵"
export function formatNumber(value: unknown, maxFraction = 3): string {
  if (value === null || value === undefined || value === "") return "—";
  const number = Number(toLatinDigits(value));
  if (!Number.isFinite(number)) return String(value);
  const factor = 10 ** maxFraction;
  const rounded = Math.round(number * factor) / factor;
  const [integerPart, fraction] = String(Math.abs(rounded)).split(".");
  const text = `${rounded < 0 ? "-" : ""}${groupThousands(integerPart)}${fraction ? `.${fraction}` : ""}`;
  return toPersianDigits(text).replace(/,/g, "٬").replace(".", "٫");
}

// نمایش مبلغ: "45000.00" → "۴۵٬۰۰۰ تومان"
export function formatMoney(value: unknown): string {
  const text = formatNumber(value, 2);
  return text === "—" ? text : `${text} تومان`;
}

export function formatPercent(value: unknown): string {
  const text = formatNumber(value, 2);
  return text === "—" ? text : `${text}٪`;
}

// ---------- تاریخ ----------
export const normalizeApiDate = (value: unknown): string => (value ? String(value).slice(0, 10) : "");

// "2026-03-21" → DateObject شمسی
export function apiDateToPersian(value: unknown): DateObject | null {
  const apiDate = normalizeApiDate(value);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(apiDate)) return null;
  const date = new DateObject({ date: apiDate, format: API_DATE_FORMAT, calendar: gregorian, locale: gregorian_en });
  return date.isValid ? date.convert(persian, persian_fa) : null;
}

// DateObject (هر تقویمی) → "YYYY-MM-DD" میلادی
export function toApiDate(value: DateObject | null | undefined): string {
  if (!value) return "";
  const converted = new DateObject(value).convert(gregorian, gregorian_en);
  return converted.isValid ? converted.format(API_DATE_FORMAT) : "";
}

// تاریخ API ("2026-03-21") → "۱۴۰۵/۰۱/۰۱"
export function formatDate(value: unknown): string {
  const date = apiDateToPersian(value);
  return date ? date.format("YYYY/MM/DD") : "—";
}

// زمان کامل (createdAt، closedAt، ...) → "۱۴۰۵/۰۱/۰۱ ۱۴:۳۰"
export function formatDateTime(value: unknown): string {
  if (!value) return "—";
  const time = new Date(String(value));
  if (Number.isNaN(time.getTime())) return "—";
  return new DateObject({ date: time, calendar: persian, locale: persian_fa }).format("YYYY/MM/DD HH:mm");
}

export function todayApiDate(): string {
  return new DateObject({ calendar: gregorian, locale: gregorian_en }).format(API_DATE_FORMAT);
}

export const persianCalendar = persian;
export const persianLocale = persian_fa;
