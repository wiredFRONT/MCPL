# a React Aria switch: the real checkbox is on the page but shrunk to nothing, so its label is what gets lit

React Aria keeps a native checkbox with role=switch, visually hidden inside the label, and draws beside it. The native handler sets it; the spotlight must surround the label a person can see, not a one-pixel box.
