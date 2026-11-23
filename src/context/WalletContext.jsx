import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { ethers } from 'ethers';

const WalletContext = createContext(null);

// Remembers that the user connected, so we can silently restore the session on reload
// (and respect an explicit "Disconnect" even if MetaMask still holds the permission).
const STORAGE_KEY = 'rentverse.walletConnected';

const METAMASK_DOWNLOAD_URL = 'https://metamask.io/download/';

const CHAINS = {
  1: { name: 'Ethereum', symbol: 'ETH' },
  11155111: { name: 'Sepolia', symbol: 'ETH' },
  17000: { name: 'Holesky', symbol: 'ETH' },
  137: { name: 'Polygon', symbol: 'POL' },
  56: { name: 'BNB Chain', symbol: 'BNB' },
  10: { name: 'Optimism', symbol: 'ETH' },
  42161: { name: 'Arbitrum', symbol: 'ETH' },
  8453: { name: 'Base', symbol: 'ETH' },
  59144: { name: 'Linea', symbol: 'ETH' },
  43114: { name: 'Avalanche', symbol: 'AVAX' },
};

export const getChainInfo = (chainId) =>
  CHAINS[chainId] || { name: chainId ? `Chain ${chainId}` : 'Unknown', symbol: 'ETH' };

export const shortenAddress = (address) =>
  address ? `${address.slice(0, 6)}…${address.slice(-4)}` : '';

const readStorage = () => {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
};

const writeStorage = (value) => {
  try {
    if (value) localStorage.setItem(STORAGE_KEY, 'true');
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* storage unavailable (private mode etc.) — not critical */
  }
};

// Prefer MetaMask when several wallet extensions inject into window.ethereum.
const getProvider = () => {
  if (typeof window === 'undefined' || !window.ethereum) return null;
  const { ethereum } = window;
  if (Array.isArray(ethereum.providers) && ethereum.providers.length) {
    return ethereum.providers.find((p) => p.isMetaMask) || ethereum.providers[0];
  }
  return ethereum;
};

const isMobile = () =>
  typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

const describeError = (err) => {
  switch (err?.code) {
    case 4001:
      return 'Connection request was rejected in MetaMask.';
    case -32002:
      return 'A MetaMask request is already open. Open the MetaMask extension to continue.';
    default:
      return err?.message || 'Could not connect to MetaMask.';
  }
};

export function WalletProvider({ children }) {
  const [account, setAccount] = useState('');
  const [chainId, setChainId] = useState(null);
  const [balance, setBalance] = useState('');
  const [status, setStatus] = useState('idle'); // idle | connecting | connected
  const [error, setError] = useState(null); // { message, installUrl? }
  const providerRef = useRef(null);

  const isInstalled = Boolean(getProvider());

  const refreshBalance = useCallback(async (address) => {
    const provider = providerRef.current;
    if (!provider || !address) return;
    try {
      const wei = await provider.request({ method: 'eth_getBalance', params: [address, 'latest'] });
      setBalance(ethers.utils.formatEther(wei));
    } catch {
      setBalance('');
    }
  }, []);

  const applyAccounts = useCallback(
    (accounts) => {
      if (accounts && accounts.length) {
        const next = ethers.utils.getAddress(accounts[0]); // checksum format
        setAccount(next);
        setStatus('connected');
        refreshBalance(next);
      } else {
        // User locked MetaMask or removed this site's permission.
        setAccount('');
        setBalance('');
        setStatus('idle');
        writeStorage(false);
      }
    },
    [refreshBalance]
  );

  const loadChainId = useCallback(async () => {
    const provider = providerRef.current;
    if (!provider) return;
    try {
      const hex = await provider.request({ method: 'eth_chainId' });
      setChainId(parseInt(hex, 16));
    } catch {
      setChainId(null);
    }
  }, []);

  const connect = useCallback(async () => {
    setError(null);
    const provider = getProvider();

    if (!provider) {
      if (isMobile()) {
        // Open this page inside the MetaMask mobile app's browser.
        const { host, pathname, search } = window.location;
        window.location.href = `https://metamask.app.link/dapp/${host}${pathname}${search}`;
        return;
      }
      setError({
        message: 'MetaMask is not installed in this browser.',
        installUrl: METAMASK_DOWNLOAD_URL,
      });
      return;
    }

    providerRef.current = provider;
    setStatus('connecting');
    try {
      const accounts = await provider.request({ method: 'eth_requestAccounts' });
      await loadChainId();
      applyAccounts(accounts);
      if (accounts.length) writeStorage(true);
    } catch (err) {
      setStatus('idle');
      setError({ message: describeError(err) });
    }
  }, [applyAccounts, loadChainId]);

  const disconnect = useCallback(async () => {
    const provider = providerRef.current;
    setAccount('');
    setBalance('');
    setStatus('idle');
    setError(null);
    writeStorage(false);
    // Ask MetaMask to drop this site's permission too (supported by MetaMask; ignored elsewhere).
    try {
      await provider?.request({ method: 'wallet_revokePermissions', params: [{ eth_accounts: {} }] });
    } catch {
      /* not supported by this wallet — local disconnect is enough */
    }
  }, []);

  const clearError = useCallback(() => setError(null), []);

  // Silently restore a previous session and subscribe to wallet events.
  useEffect(() => {
    const provider = getProvider();
    if (!provider) return undefined;
    providerRef.current = provider;

    if (readStorage()) {
      provider
        .request({ method: 'eth_accounts' })
        .then((accounts) => {
          loadChainId();
          applyAccounts(accounts);
        })
        .catch(() => writeStorage(false));
    }

    const handleAccountsChanged = (accounts) => {
      if (!readStorage()) return; // user disconnected in our UI
      applyAccounts(accounts);
    };
    const handleChainChanged = (hex) => {
      setChainId(parseInt(hex, 16));
    };

    provider.on?.('accountsChanged', handleAccountsChanged);
    provider.on?.('chainChanged', handleChainChanged);
    return () => {
      provider.removeListener?.('accountsChanged', handleAccountsChanged);
      provider.removeListener?.('chainChanged', handleChainChanged);
    };
  }, [applyAccounts, loadChainId]);

  // Balance depends on the network, so refresh it whenever the chain changes.
  useEffect(() => {
    if (account) refreshBalance(account);
  }, [account, chainId, refreshBalance]);

  const value = useMemo(
    () => ({
      account,
      chainId,
      chain: getChainInfo(chainId),
      balance,
      status,
      isConnected: status === 'connected' && Boolean(account),
      isConnecting: status === 'connecting',
      isInstalled,
      error,
      connect,
      disconnect,
      clearError,
    }),
    [account, chainId, balance, status, isInstalled, error, connect, disconnect, clearError]
  );

  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>;
}

export function useWalletContext() {
  const ctx = useContext(WalletContext);
  if (!ctx) throw new Error('useWallet must be used inside <WalletProvider>');
  return ctx;
}
