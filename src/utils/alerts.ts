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

export const confirmAction = async (text: string, confirmText = "بله، انجام شود") =>
  (await base.fire({ icon: "warning", title: "تأیید عملیات", text, showCancelButton: true, confirmButtonText: confirmText, reverseButtons: true })).isConfirmed;

function escapeHtml(s: string) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
}
