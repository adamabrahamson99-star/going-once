import { createContext, useContext } from 'react';

export type Sound = 'cue' | 'lot' | 'up' | 'down' | 'bid' | 'tap';
export const feedbackDefaults = { Sound: true, Music: true, Haptics: true, 'Reduce motion': false };
export type FeedbackPrefs = typeof feedbackDefaults;
export type FeedbackPref = keyof FeedbackPrefs;

export type Feedback = {
  prefs: FeedbackPrefs;
  loaded: boolean;
  toggle: (pref: FeedbackPref) => void;
  play: (sound: Sound) => void;
  /** True when decorative motion should stop; null until both saved and system settings are known. */
  still: boolean | null;
};

export const FeedbackContext = createContext<Feedback>({
  prefs: feedbackDefaults,
  loaded: false,
  toggle: () => {},
  play: () => {},
  still: null,
});

export const useFeedback = () => useContext(FeedbackContext);
