import React from "react";
import DatePicker from "react-multi-date-picker";
import DateObject from "react-date-object";
import { apiDateToPersian, formatNumberInput, parseNumberInput, persianCalendar, persianLocale, toApiDate } from "utils/format";
import { inputClass } from "./ui";

// انتخاب تاریخ شمسی؛ مقدار ورودی و خروجی به شکل API ("YYYY-MM-DD" میلادی) است.
export function PersianDateInput({ value, onChange, disabled, placeholder = "انتخاب تاریخ" }: { value: string; onChange: (value: string) => void; disabled?: boolean; placeholder?: string }) {
  return (
    <DatePicker
      value={apiDateToPersian(value) || ""}
      onChange={(date: DateObject | DateObject[] | null) => onChange(toApiDate(Array.isArray(date) ? date[0] : date))}
      calendar={persianCalendar}
      locale={persianLocale}
      format="YYYY/MM/DD"
      calendarPosition="bottom-right"
      inputClass={inputClass}
      containerClassName="w-full"
      placeholder={placeholder}
      disabled={disabled}
      portal
      zIndex={1100}
      editable={false}
    />
  );
}

// ورودی عدد/مبلغ با جداکننده‌ی هزارگان؛ ارقام فارسی را هم می‌پذیرد. value رشته‌ی عددی خالص است.
export function NumberInput({
  value,
  onChange,
  money,
  integer,
  disabled,
  placeholder,
  suffix,
  label,
}: {
  value: string;
  onChange: (value: string) => void;
  money?: boolean;
  integer?: boolean;
  disabled?: boolean;
  placeholder?: string;
  suffix?: string;
  label?: string;
}) {
  const maxFraction = integer ? 0 : money ? 2 : 3;
  return (
    <div className={`number-input ${suffix ? "has-suffix" : ""}`}>
      <input
        type="text"
        inputMode={integer ? "numeric" : "decimal"}
        className={inputClass}
        aria-label={label}
        value={formatNumberInput(value, maxFraction)}
        disabled={disabled}
        placeholder={placeholder}
        onChange={(event) => {
          const raw = parseNumberInput(event.target.value, maxFraction);
          onChange(integer ? raw.split(".")[0] : raw);
        }}
      />
      {suffix && <span>{suffix}</span>}
    </div>
  );
}
