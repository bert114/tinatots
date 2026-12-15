import { Check } from 'lucide-react';

const PRESS_FX =
  'transition-[transform,box-shadow,background-color,color] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] active:translate-y-[2px] active:shadow-none motion-reduce:transition-none motion-reduce:active:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C43670] disabled:cursor-not-allowed disabled:opacity-55 disabled:active:translate-y-0';

export function BoothPropOptions({ accessory, onChange, disabled = false, setup = false }) {
  return (
    <div role="group" aria-label="Classic Booth props" className={setup ? "grid grid-cols-3 gap-2 sm:gap-4" : "grid grid-cols-3 gap-2"}>
      {[
        { id: 'off', label: 'Off' },
        { id: 'sunglasses', label: 'Sunglasses' },
        { id: 'cowboy-hat', label: 'Cowboy Hat' },
      ].map(({ id, label }) => {
        const isSelected = accessory === id;
        return (
          <button
            key={id}
            type="button"
            disabled={disabled}
            aria-pressed={isSelected}
            onClick={() => onChange(id)}
            className={`relative flex flex-col items-center justify-center gap-1 rounded-[14px] border-2 px-0.5 py-2 text-center sm:px-2 ${setup ? 'min-h-28 text-xs sm:min-h-44 sm:text-base [&>svg]:size-10 sm:[&>svg]:size-16' : 'min-h-16 text-xs'} leading-tight font-extrabold text-[#6B1B3D] ${PRESS_FX} ${
              isSelected
                ? 'border-[#C43670] bg-[#F3CC97] shadow-[0_2px_0_#C43670]'
                : 'border-[#9B5672] bg-[#FBF4EB] hover:border-[#C43670] hover:bg-[#FBD9E5]'
            }`}
          >
            {isSelected ? (
              <span
                aria-hidden="true"
                className="absolute top-1 right-1 inline-flex h-4 w-4 items-center justify-center rounded-full border border-[#C43670] bg-[#FBF4EB] text-[#C43670]"
              >
                <Check className="h-2.5 w-2.5 stroke-[3]" />
              </span>
            ) : null}
            {id === 'off' ? (
              <svg
                className="h-5 w-5 text-[#C43670]"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="8.5" />
                <path d="M6.5 17.5 17.5 6.5" />
              </svg>
            ) : id === 'sunglasses' ? (
              <svg
                className="h-5 w-5 text-[#C43670]"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M2.5 11.5h19" />
                <rect x="3.5" y="10.5" width="6.5" height="5" rx="2" fill="#FBD9E5" />
                <rect x="14" y="10.5" width="6.5" height="5" rx="2" fill="#FBD9E5" />
                <path d="M10 12.5h4" />
              </svg>
            ) : (
              <svg
                className="h-5 w-5 text-[#C43670]"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path
                  d="M6.5 15.5 8 8.5c1.2-.8 2.8.8 4 .8s2.8-1.6 4-.8l1.5 7"
                  fill="#FBD9E5"
                />
                <path d="M2.5 15.5c3.5 2 15.5 2 19 0" />
              </svg>
            )}
            <span>{setup && id === 'off' ? 'No prop' : label}</span>
          </button>
        );
      })}
    </div>
  );
}
