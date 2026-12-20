// اعتبارسنجی سمت کاربر — همان قواعد بک‌اند (utils/validators.js) تا خطا همان لحظه کنار فیلد دیده شود
import { asciiDigits } from "../services/api";

export const MIN_AGE = 18;

const digitsOnly = (v: any) => asciiDigits(String(v ?? "").trim());

export function isValidNationalCode(value: any): boolean {
  const code = digitsOnly(value);
  if (!/^\d{10}$/.test(code) || /^(\d)\1{9}$/.test(code)) return false;
  const check = Number(code[9]);
  let sum = 0;
  for (let i = 0; i < 9; i++) sum += Number(code[i]) * (10 - i);
  const r = sum % 11;
  return r < 2 ? check === r : check === 11 - r;
}

export function isValidLegalNationalId(value: any): boolean {
  const id = digitsOnly(value);
  if (!/^\d{11}$/.test(id) || /^(\d)\1{10}$/.test(id)) return false;
  const coefficients = [29, 27, 23, 19, 17, 29, 27, 23, 19, 17];
  const d = Number(id[9]) + 2;
  let sum = 0;
  for (let i = 0; i < 10; i++) sum += (Number(id[i]) + d) * coefficients[i];
  let r = sum % 11;
  if (r === 10) r = 0;
  return r === Number(id[10]);
}

export const isValidMobile = (v: any) => /^09\d{9}$/.test(digitsOnly(v));
export const isValidPostalCode = (v: any) => /^\d{10}$/.test(digitsOnly(v));

export function ageInYears(birthDate: any, at = new Date()): number {
  const b = new Date(birthDate);
  let age = at.getFullYear() - b.getFullYear();
  const m = at.getMonth() - b.getMonth();
  if (m < 0 || (m === 0 && at.getDate() < b.getDate())) age--;
  return age;
}

/** پیام خطای کد ملی (خالی = معتبر) */
export function nationalCodeError(value: any, label = "کد ملی"): string {
  const v = digitsOnly(value);
  if (!v) return "";
  if (!/^\d+$/.test(v)) return `${label} فقط باید شامل عدد باشد`;
  if (v.length !== 10) return `${label} باید ۱۰ رقم باشد`;
  return isValidNationalCode(v) ? "" : `${label} معتبر نیست (رقم کنترل با بقیه ارقام مطابقت ندارد)`;
}

export function legalIdError(value: any, label = "شناسه ملی شخص حقوقی"): string {
  const v = digitsOnly(value);
  if (!v) return "";
  if (!/^\d+$/.test(v)) return `${label} فقط باید شامل عدد باشد`;
  if (v.length !== 11) return `${label} باید ۱۱ رقم باشد`;
  return isValidLegalNationalId(v) ? "" : `${label} معتبر نیست`;
}

/** کد ملی (۱۰ رقم) یا شناسه ملی (۱۱ رقم) */
export function personIdError(value: any, label = "کد ملی / شناسه ملی"): string {
  const v = digitsOnly(value);
  if (!v) return "";
  if (v.length === 11) return legalIdError(v, label);
  return nationalCodeError(v, label);
}

export function mobileError(value: any): string {
  const v = digitsOnly(value);
  if (!v) return "";
  if (!/^\d+$/.test(v)) return "شماره تلفن همراه فقط باید شامل عدد باشد";
  if (!v.startsWith("09")) return "شماره تلفن همراه باید با ۰۹ شروع شود";
  return v.length === 11 ? "" : "شماره تلفن همراه باید ۱۱ رقم باشد";
}

export function postalCodeError(value: any): string {
  const v = digitsOnly(value);
  if (!v) return "";
  if (!/^\d+$/.test(v)) return "کد پستی فقط باید شامل عدد باشد";
  return v.length === 10 ? "" : "کد پستی باید ۱۰ رقم باشد";
}

/** گزینه ثنا به معنای «ثبت نام کرده» است؟ (مقدار true یا true_…) */
export const isSanaRegistered = (v: any) => v === true || v === "true" || String(v ?? "").startsWith("true_");
