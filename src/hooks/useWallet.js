import { useWalletContext } from '../context/WalletContext';

/**
 * Shared MetaMask wallet state. Every component that calls this sees the same
 * connection (provided by <WalletProvider> in App.jsx).
 *
 * Returns { account, chainId, chain, balance, isConnected, isConnecting,
 *           isInstalled, error, connect, disconnect, clearError }.
 * `connectWallet` / `walletAddress` / `network` are kept for older call sites.
 */
export const useWallet = () => {
  const wallet = useWalletContext();
  return {
    ...wallet,
    connectWallet: wallet.connect,
    walletAddress: wallet.account,
    network: wallet.chainId,
  };
};
