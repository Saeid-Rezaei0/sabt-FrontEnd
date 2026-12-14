import Swal from "sweetalert2";

const base = Swal.mixin({
  confirmButtonText: "باشه",
  cancelButtonText: "انصراف",
  confirmButtonColor: "#2f5fb3",
  cancelButtonColor: "#8a96a5",
  customClass: { popup: "swal-rtl" },
});

const toast = Swal.mixin({
  toast: true,
  position: "bottom-start",
  showConfirmButton: false,
  timer: 3500,
  timerProgressBar: true,
  customClass: { popup: "swal-rtl" },
});

export const alertSuccess = (text: string) => toast.fire({ icon: "success", title: text });

export const alertError = (title: string, details: string[] = []) =>
  base.fire({
    icon: "error",
    title: "خطا",
    html: `<p>${escapeHtml(title)}</p>${details.length ? `<ul class="swal-errors">${details.map((d) => `<li>${escapeHtml(d)}</li>`).join("")}</ul>` : ""}`,
  });

/** نتیجه ارسال به سازمان (موفق / بازگشت با علت / نیاز به پرداخت) */
export const alertOutcome = (opts: { icon: "success" | "error" | "warning" | "info"; title: string; text: string; details?: string[]; extra?: string; simulation?: string[] }) =>
  base.fire({
    icon: opts.icon,
    title: opts.title,
    width: 560,
    html:
      `<p>${escapeHtml(opts.text)}</p>` +
      (opts.details?.length ? `<div class="swal-reasons"><b>علت (پاسخ سازمان):</b><ul class="swal-errors">${opts.details.map((d) => `<li>${escapeHtml(d)}</li>`).join("")}</ul></div>` : "") +
      (opts.simulation?.length
        ? `<div class="swal-sim"><b>این پاسخ منفی به‌خاطر سناریوهای «شبیه‌ساز سازمان» است:</b><ul>${opts.simulation.map((d) => `<li>${escapeHtml(d)}</li>`).join("")}</ul><small>در شبیه‌ساز، هر مقداری که اضافه شود پاسخ <b>منفی</b> می‌گیرد. برای پاسخ مثبت، این مقادیر را از منوی «شبیه‌ساز سازمان» حذف کنید.</small></div>`
        : "") +
      (opts.extra ? `<p class="swal-extra">${escapeHtml(opts.extra)}</p>` : ""),
  });

export const confirmAction =async (text: string, confirmText = "بله، انجام شود") =>
  (await base.fire({ icon: "warning", title: "تأیید عملیات", text, showCancelButton: true, confirmButtonText: confirmText, reverseButtons: true })).isConfirmed;

function escapeHtml(s: string) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
}
