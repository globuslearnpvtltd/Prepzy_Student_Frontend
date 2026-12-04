// Status icons of the Manage Plans page (offline, error, loading). Inlined, not <img>: they show while offline, when
// a file the browser never fetched can't load.

const ICONS = {
  offline:
    '<svg width="100%" height="100%" viewBox="0 0 18 18" fill="none" xmlns="http://www.w3.org/2000/svg"><g><path d="M9 15H9.0075" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="stroke:var(--color-warning-strong)"/><path d="M6.375 12.3225C7.07598 11.6354 8.01843 11.2505 9 11.2505C9.98157 11.2505 10.924 11.6354 11.625 12.3225" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="stroke:var(--color-warning-strong)"/><path d="M1.5 6.615C2.42547 5.78418 3.48231 5.11257 4.6275 4.6275" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="stroke:var(--color-warning-strong)"/><path d="M7.995 3.75C11.0025 3.48 14.1 4.425 16.5 6.57" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="stroke:var(--color-warning-strong)"/><path d="M12.6375 8.4375C13.2485 8.77781 13.809 9.20192 14.3025 9.6975" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="stroke:var(--color-warning-strong)"/><path d="M3.75 9.75C4.82094 8.67901 6.19104 7.95735 7.68 7.68" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="stroke:var(--color-warning-strong)"/><path d="M1.5 1.5L16.5 16.5" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="stroke:var(--color-warning-strong)"/></g></svg>',
  error:
    '<svg width="100%" height="100%" viewBox="0 0 26 26" fill="none" xmlns="http://www.w3.org/2000/svg"><g><path d="M23.8333 13C23.8333 18.9831 18.9831 23.8333 13 23.8333C7.01691 23.8333 2.16667 18.9831 2.16667 13C2.16667 7.01691 7.01691 2.16667 13 2.16667C18.9831 2.16667 23.8333 7.01691 23.8333 13Z" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="stroke:var(--color-danger-strong)"/><path d="M13 8.66667V13" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="stroke:var(--color-danger-strong)"/><path d="M13 17.3333H13.01" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="stroke:var(--color-danger-strong)"/></g></svg>',
  retry:
    '<svg width="100%" height="100%" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg"><g><path d="M2 8C2 6.4087 2.63214 4.88258 3.75736 3.75736C4.88258 2.63214 6.4087 2 8 2C9.67737 2.00631 11.2874 2.66082 12.4933 3.82667L14 5.33333" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" stroke="white"/><path d="M14 2V5.33333H10.6667" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" stroke="white"/><path d="M14 8C14 9.5913 13.3679 11.1174 12.2426 12.2426C11.1174 13.3679 9.5913 14 8 14C6.32263 13.9937 4.71265 13.3392 3.50667 12.1733L2 10.6667" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" stroke="white"/><path d="M5.33333 10.6667H2V14" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" stroke="white"/></g></svg>',
  alert:
    '<svg width="100%" height="100%" viewBox="0 0 14 14" fill="none" xmlns="http://www.w3.org/2000/svg"><g><path d="M12.8333 7C12.8333 10.2217 10.2217 12.8333 7 12.8333C3.77834 12.8333 1.16667 10.2217 1.16667 7C1.16667 3.77834 3.77834 1.16667 7 1.16667C10.2217 1.16667 12.8333 3.77834 12.8333 7Z" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="stroke:var(--color-danger-strong)"/><path d="M7 4.66667V7" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="stroke:var(--color-danger-strong)"/><path d="M7 9.33333H7.00583" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="stroke:var(--color-danger-strong)"/></g></svg>',
  'loader-button':
    '<svg width="100%" height="100%" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg"><g><path d="M14 8C14 9.26704 13.5989 10.5015 12.8541 11.5266C12.1094 12.5517 11.0593 13.3147 9.85424 13.7062C8.64922 14.0978 7.35118 14.0978 6.14614 13.7063C4.9411 13.3149 3.89092 12.5519 3.14611 11.5269C2.4013 10.5019 2.0001 9.26744 2 8.0004C1.9999 6.73336 2.40091 5.49881 3.14555 4.47369C3.8902 3.44856 4.94026 2.68547 6.14524 2.2938C7.35021 1.90212 8.64826 1.90196 9.85333 2.29333" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" stroke="white"/></g></svg>',
  'loader-toast':
    '<svg width="100%" height="100%" viewBox="0 0 18 18" fill="none" xmlns="http://www.w3.org/2000/svg"><g><path d="M15.75 9C15.75 10.4254 15.2987 11.8142 14.4609 12.9674C13.6231 14.1206 12.4417 14.979 11.086 15.4195C9.73038 15.86 8.27008 15.8601 6.91441 15.4196C5.55874 14.9792 4.37729 14.1209 3.53938 12.9678C2.70147 11.8147 2.25011 10.4259 2.25 9.00045C2.24989 7.57503 2.70102 6.18616 3.53875 5.0329C4.37647 3.87963 5.55779 3.02116 6.91339 2.58052C8.26899 2.13989 9.72929 2.1397 11.085 2.58" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="stroke:var(--color-loader-light)"/></g></svg>',
  'toast-ok':
    '<svg width="100%" height="100%" viewBox="0 0 18 18" fill="none" xmlns="http://www.w3.org/2000/svg"><g><path d="M16.5 8.31V9C16.4991 10.6173 15.9754 12.191 15.007 13.4864C14.0386 14.7817 12.6775 15.7294 11.1265 16.1879C9.57557 16.6465 7.91794 16.5914 6.40085 16.0309C4.88376 15.4705 3.58849 14.4346 2.70822 13.0778C1.82795 11.721 1.40984 10.116 1.51625 8.50224C1.62267 6.88842 2.2479 5.35224 3.29871 4.1228C4.34951 2.89336 5.76958 2.03654 7.34714 1.68011C8.92469 1.32368 10.5752 1.48675 12.0525 2.145" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="stroke:var(--color-success-light)"/><path d="M6.75 8.25L9 10.5L16.5 3" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="stroke:var(--color-success-light)"/></g></svg>',
  'toast-error':
    '<svg width="100%" height="100%" viewBox="0 0 18 18" fill="none" xmlns="http://www.w3.org/2000/svg"><g><path d="M16.5 9C16.5 13.1421 13.1421 16.5 9 16.5C4.85786 16.5 1.5 13.1421 1.5 9C1.5 4.85786 4.85786 1.5 9 1.5C13.1421 1.5 16.5 4.85786 16.5 9Z" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="stroke:var(--color-danger-light)"/><path d="M11.25 6.75L6.75 11.25" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="stroke:var(--color-danger-light)"/><path d="M6.75 6.75L11.25 11.25" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="stroke:var(--color-danger-light)"/></g></svg>',
} as const;

export type StateIconName = keyof typeof ICONS;

export function StateIcon({ name, size, className = '' }: { name: StateIconName; size: number; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 ${className}`}
      style={{ width: size, height: size }}
      dangerouslySetInnerHTML={{ __html: ICONS[name] }}
    />
  );
}
