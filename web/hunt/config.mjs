// Each example synthesizes a complete mono recording in memory. Times are seconds.
export const samples = [
  {title: "Ceiling hum", pitch: 120, length: 1, starts: [6, 60, 114, 168, 222], seconds: 240},
  {title: "Quick chirps", pitch: 1840, length: 0.3, starts: [2, 9, 16, 23, 30, 37], seconds: 42},
  {title: "Uneven knocks", pitch: 170, length: 0.5, starts: [3, 8, 17, 21, 37], seconds: 43},
];
export const options = {
  maxMiB: 48, maxSeconds: 600, maxLogHours: 12,
  defaultRise: 10, minDuration: 0.2,
  bands: [
    ["Low hum", 30, 240],
    ["Mid tones", 250, 1000],
    ["High chirps", 1010, 4000],
    ["All bands", 30, 4000],
  ],
};
