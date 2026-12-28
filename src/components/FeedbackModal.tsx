import React, { useState } from 'react';
import { X, Heart, Send, Check } from 'lucide-react';

interface FeedbackModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const FeedbackModal: React.FC<FeedbackModalProps> = ({ isOpen, onClose }) => {
  const [feedbackText, setFeedbackText] = useState('');
  const [category, setCategory] = useState<'bug' | 'feature' | 'general'>('feature');
  const [submitted, setSubmitted] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    setTimeout(() => {
      setSubmitted(false);
      setFeedbackText('');
      onClose();
    }, 1500);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
      <div className="relative w-full max-w-md bg-[#191f26] border border-[#2c3540] rounded-2xl shadow-2xl p-6 text-slate-200">
        <div className="flex items-center justify-between pb-3 border-b border-[#2c3540]">
          <h3 className="font-scifi text-lg font-bold text-white flex items-center gap-2">
            <Heart className="w-4 h-4 text-pink-400 fill-current" />
            <span>COMMUNITY FEEDBACK</span>
          </h3>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {submitted ? (
          <div className="py-8 text-center space-y-2">
            <div className="w-10 h-10 rounded-full bg-teal-500/20 text-teal-300 flex items-center justify-center mx-auto">
              <Check className="w-6 h-6" />
            </div>
            <h4 className="font-scifi font-bold text-white">Thank you, Citizen!</h4>
            <p className="text-xs font-mono text-slate-400">
              Your telemetry and suggestions help make H.E.L.M. the best hauling tool in the 'verse.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4 mt-4 text-xs font-mono">
            <div>
              <label className="block text-slate-400 uppercase text-[11px] mb-1">
                Category
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(['feature', 'bug', 'general'] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`py-1.5 rounded-lg border text-center capitalize transition-colors ${
                      category === cat
                        ? 'bg-teal-500/20 border-teal-500/50 text-teal-300 font-bold'
                        : 'bg-[#151a20] border-[#2c3540] text-slate-400 hover:text-white'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-slate-400 uppercase text-[11px] mb-1">
                Your Feedback / OCR Improvement Suggestion
              </label>
              <textarea
                value={feedbackText}
                onChange={(e) => setFeedbackText(e.target.value)}
                rows={4}
                required
                placeholder="Share your thoughts on container decomposition, OCR contract recognition, or map accuracy..."
                className="w-full bg-[#151a20] border border-[#2c3540] rounded-lg p-2.5 text-white font-mono focus:outline-none focus:border-teal-400"
              />
            </div>

            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-teal-500/20 hover:bg-teal-500/30 text-teal-300 border border-teal-500/50 hover:border-teal-400 font-bold text-xs flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer font-mono"
            >
              <Send className="w-3.5 h-3.5" />
              <span>TRANSMIT FEEDBACK</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
