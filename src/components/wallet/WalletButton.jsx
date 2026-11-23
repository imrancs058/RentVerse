import { useEffect, useRef, useState } from 'react';
import { FiChevronDown, FiCopy, FiCheck, FiLogOut, FiX, FiExternalLink } from 'react-icons/fi';
import { useWallet } from '../../hooks/useWallet';
import { shortenAddress } from '../../context/WalletContext';

const formatBalance = (balance) => {
  const n = Number(balance);
  if (!balance || Number.isNaN(n)) return '—';
  if (n === 0) return '0';
  return n < 0.0001 ? '<0.0001' : n.toLocaleString(undefined, { maximumFractionDigits: 4 });
};

function Spinner() {
  return (
    <svg className="animate-spin -ml-1 mr-2 h-4 w-4" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
    </svg>
  );
}

export function WalletError({ className = '' }) {
  const { error, clearError } = useWallet();

  useEffect(() => {
    if (!error) return undefined;
    const t = setTimeout(clearError, 8000);
    return () => clearTimeout(t);
  }, [error, clearError]);

  if (!error) return null;
  return (
    <div
      role="alert"
      className={`flex items-start gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700 shadow-lg dark:border-red-800 dark:bg-red-950 dark:text-red-200 ${className}`}
    >
      <div className="flex-1">
        <p>{error.message}</p>
        {error.installUrl && (
          <a
            href={error.installUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-1 inline-flex items-center font-medium underline"
          >
            Install MetaMask <FiExternalLink className="ml-1" size={12} />
          </a>
        )}
      </div>
      <button type="button" onClick={clearError} aria-label="Dismiss" className="shrink-0 opacity-70 hover:opacity-100">
        <FiX size={16} />
      </button>
    </div>
  );
}

function useCopy() {
  const [copied, setCopied] = useState(false);
  const copy = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard blocked — ignore */
    }
  };
  return [copied, copy];
}

/** Desktop navbar button: "Connect" → address pill with a dropdown. */
export default function WalletButton() {
  const { account, chain, balance, isConnected, isConnecting, connect, disconnect } = useWallet();
  const [open, setOpen] = useState(false);
  const [copied, copy] = useCopy();
  const ref = useRef(null);

  // Close the dropdown on outside click / Escape.
  useEffect(() => {
    if (!open) return undefined;
    const onClick = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  useEffect(() => {
    if (!isConnected) setOpen(false);
  }, [isConnected]);

  if (!isConnected) {
    return (
      <div className="relative">
        <button className="btn disabled:opacity-70" onClick={connect} disabled={isConnecting}>
          {isConnecting && <Spinner />}
          {isConnecting ? 'Connecting…' : 'Connect'}
        </button>
        <WalletError className="absolute right-0 top-full z-50 mt-2 w-72" />
      </div>
    );
  }

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="inline-flex items-center gap-2 rounded-md border border-secondary-200 bg-white px-3 py-2 text-sm font-medium text-secondary-800 shadow-sm hover:bg-secondary-50 focus:outline-none focus:ring-2 focus:ring-primary-500 dark:border-secondary-700 dark:bg-secondary-800 dark:text-white dark:hover:bg-secondary-700"
      >
        <span className="h-2 w-2 rounded-full bg-green-500" aria-hidden="true" />
        <span className="hidden lg:inline text-secondary-500 dark:text-secondary-300">{chain.name}</span>
        <span className="font-mono">{shortenAddress(account)}</span>
        <FiChevronDown className={`transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 z-50 mt-2 w-72 rounded-lg border border-secondary-200 bg-white p-4 shadow-lg dark:border-secondary-700 dark:bg-secondary-800"
        >
          <p className="text-xs uppercase tracking-wide text-secondary-500 dark:text-secondary-400">Connected with MetaMask</p>
          <p className="mt-1 break-all font-mono text-sm text-secondary-900 dark:text-white">{account}</p>

          <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
            <div>
              <dt className="text-secondary-500 dark:text-secondary-400">Network</dt>
              <dd className="font-medium text-secondary-900 dark:text-white">{chain.name}</dd>
            </div>
            <div>
              <dt className="text-secondary-500 dark:text-secondary-400">Balance</dt>
              <dd className="font-medium text-secondary-900 dark:text-white">
                {formatBalance(balance)} {chain.symbol}
              </dd>
            </div>
          </dl>

          <div className="mt-4 flex gap-2">
            <button type="button" onClick={() => copy(account)} className="btn-secondary flex-1 justify-center">
              {copied ? <FiCheck className="mr-1" /> : <FiCopy className="mr-1" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                disconnect();
              }}
              className="inline-flex flex-1 items-center justify-center rounded-md bg-red-50 px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-100 dark:bg-red-950 dark:text-red-300 dark:hover:bg-red-900"
            >
              <FiLogOut className="mr-1" /> Disconnect
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Full-width variant for the mobile menu. */
export function MobileWalletSection({ onDone }) {
  const { account, chain, balance, isConnected, isConnecting, connect, disconnect } = useWallet();

  if (!isConnected) {
    return (
      <div>
        <button
          className="flex w-full items-center px-3 py-2 text-left text-base font-medium text-white bg-primary-600 hover:bg-primary-700 disabled:opacity-70"
          onClick={connect}
          disabled={isConnecting}
        >
          {isConnecting && <Spinner />}
          {isConnecting ? 'Connecting…' : 'Connect'}
        </button>
        <WalletError className="mx-3 mt-2" />
      </div>
    );
  }

  return (
    <div className="border-t border-secondary-200 px-3 pt-3 dark:border-secondary-700">
      <div className="flex items-center gap-2 text-sm text-secondary-600 dark:text-secondary-300">
        <span className="h-2 w-2 rounded-full bg-green-500" aria-hidden="true" />
        {chain.name} · {formatBalance(balance)} {chain.symbol}
      </div>
      <p className="mt-1 font-mono text-base text-secondary-900 dark:text-white">{shortenAddress(account)}</p>
      <button
        type="button"
        className="mt-2 flex w-full items-center px-3 py-2 text-left text-base font-medium text-red-700 bg-red-50 hover:bg-red-100 dark:bg-red-950 dark:text-red-300"
        onClick={() => {
          disconnect();
          onDone?.();
        }}
      >
        <FiLogOut className="mr-2" /> Disconnect
      </button>
    </div>
  );
}
