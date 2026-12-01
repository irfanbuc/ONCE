import React from 'react';

interface Props {
  size?: number;
  className?: string;
}

export const OnceChatLogo: React.FC<Props> = ({ size = 32, className = '' }) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect width="40" height="40" rx="12" fill="#FFFC00" />
      <path
        d="M20 8.5C15.3 8.5 11.7 12.1 11.7 16.8V21.1C11.7 22.9 10.6 24.4 9.1 25.3C8.4 25.7 8.7 26.8 9.5 26.9C11 27.1 12.4 27.8 13.4 29C14.7 30.6 16.9 31.5 20 31.5C23.1 31.5 25.3 30.6 26.6 29C27.6 27.8 29 27.1 30.5 26.9C31.3 26.8 31.6 25.7 30.9 25.3C29.4 24.4 28.3 22.9 28.3 21.1V16.8C28.3 12.1 24.7 8.5 20 8.5Z"
        fill="#0B0C0E"
      />
      <circle cx="20" cy="18.2" r="2.6" fill="#FFFC00" />
    </svg>
  );
};
