import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { KeyRound, Sparkles, Eye, EyeOff, ExternalLink, Check, ArrowRight, Loader2 } from 'lucide-react';
import { store } from '../store';

export default function OpenRouterKeyModal({ isOpen, onClose, onSaveSuccess }) {
  const navigate = useNavigate();
  const [apiKey, setApiKey] = useState(() => store.getOpenRouterKey());
  const [showKey, setShowKey] = useState(false);
  const [saving, setSaving] = useState(false);
  const [verifyingText, setVerifyingText] = useState('');
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const handleSave = async (e) => {
    e?.preventDefault();
    const cleanKey = apiKey.trim();
    if (!cleanKey) {
      setError('Please enter a valid OpenRouter API Key or click "Skip for Now"');
      return;
    }

    try {
      setSaving(true);
      setError('');
      setVerifyingText('Testing API key connection...');

      // 1. Verify OpenRouter API key connection
      try {
        const verifyRes = await store.apiPost('/api/ai/verify-key', {
          apiKey: cleanKey
        });

        if (!verifyRes || !verifyRes.valid) {
          setError(verifyRes?.error || 'Invalid OpenRouter API key. Verification failed.');
          setSaving(false);
          setVerifyingText('');
          return;
        }
      } catch (vErr) {
        const errDetail = vErr.response?.data?.error || vErr.message || 'Verification failed';
        setError(`API key verification failed: ${errDetail}`);
        setSaving(false);
        setVerifyingText('');
        return;
      }

      setVerifyingText('Saving key and navigating to dashboard...');

      // 2. Save key locally and sync to server DB settings
      store.setOpenRouterKey(cleanKey);

      try {
        await store.apiPost('/api/settings', {
          openrouterApiKey: cleanKey
        });
      } catch (err) {
        console.warn('Could not sync key to server settings DB:', err.message);
      }

      sessionStorage.setItem('openrouter_key_prompt_dismissed', 'true');
      if (onSaveSuccess) onSaveSuccess(cleanKey);
      onClose();

      // 3. Move user directly to Dashboard
      navigate('/dashboard');
    } catch (err) {
      setError('Failed to process API key. Please try again.');
    } finally {
      setSaving(false);
      setVerifyingText('');
    }
  };

  const handleSkip = () => {
    sessionStorage.setItem('openrouter_key_prompt_dismissed', 'true');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4 animate-fade-in">
      <div className="relative w-full max-w-md rounded-2xl bg-[#0D0D0F] border border-[#27272B] p-6 shadow-[0_24px_64px_rgba(0,0,0,0.8)] text-[#e2e8f0]">
        
        {/* Glow accent */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-40 h-1 bg-gradient-to-r from-transparent via-[#4FC3F7] to-transparent rounded-full opacity-70" />

        {/* Header Icon */}
        <div className="flex justify-center mb-5">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#4FC3F7]/20 to-[#CE93D8]/20 border border-[#4FC3F7]/30 flex items-center justify-center shadow-[0_0_24px_rgba(79,195,247,0.2)]">
            <Sparkles className="text-[#4FC3F7]" size={26} />
          </div>
        </div>

        {/* Title */}
        <h2 className="text-xl font-bold text-center text-white mb-2 tracking-tight">
          Configure AI Features
        </h2>
        <p className="text-xs text-[#94a3b8] text-center leading-relaxed mb-6">
          GitLytics provides AI commit analysis, automated task scheduling, and developer summary reports via <strong className="text-white">OpenRouter</strong>.
        </p>

        {/* Key Input Form */}
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#cbd5e1] mb-2 flex items-center gap-1.5">
              <KeyRound size={13} className="text-[#4FC3F7]" />
              OpenRouter API Key
            </label>
            <div className="relative">
              <input
                type={showKey ? 'text' : 'password'}
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="sk-or-v1-..."
                className="w-full h-11 px-3.5 pr-10 rounded-xl bg-[#161619] border border-[#27272B] text-sm text-white placeholder-[#64748b] focus:outline-none focus:border-[#4FC3F7] transition-all font-mono"
              />
              <button
                type="button"
                onClick={() => setShowKey(!showKey)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748b] hover:text-[#e2e8f0] transition-colors"
                title={showKey ? 'Hide key' : 'Show key'}
              >
                {showKey ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
            {error && <p className="text-xs text-[#EF9A9A] mt-2">{error}</p>}
          </div>

          {/* External key info link */}
          <div className="p-3 rounded-xl bg-[#161619] border border-[#27272B] flex items-center justify-between text-xs text-[#94a3b8]">
            <span>Need an OpenRouter API key?</span>
            <a
              href="https://openrouter.ai/keys"
              target="_blank"
              rel="noreferrer"
              className="text-[#4FC3F7] hover:underline inline-flex items-center gap-1 font-medium"
            >
              Get Free Key <ExternalLink size={12} />
            </a>
          </div>

          {/* Buttons Stack */}
          <div className="pt-2 flex flex-col gap-2.5">
            <button
              type="submit"
              disabled={saving}
              className="w-full h-11 rounded-xl bg-gradient-to-r from-[#4FC3F7] to-[#29B6F6] text-black font-semibold text-sm flex items-center justify-center gap-2 hover:opacity-95 transition-all shadow-[0_0_20px_rgba(79,195,247,0.3)] disabled:opacity-50 cursor-pointer"
            >
              {saving ? (
                <span className="flex items-center gap-2">
                  <Loader2 size={16} className="animate-spin" />
                  {verifyingText || 'Verifying Connection...'}
                </span>
              ) : (
                <>
                  <Check size={16} /> Save Key & Enable AI
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleSkip}
              className="w-full h-10 rounded-xl bg-transparent hover:bg-white/5 text-[#94a3b8] hover:text-white font-medium text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              Skip for Now <ArrowRight size={13} />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
