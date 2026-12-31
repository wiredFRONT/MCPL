# a Headless UI listbox: with no list of options to check against, a suggestion that matches no option's words is not placed and is never reported as kept or changed

The button has aria-haspopup=listbox and no combobox role; the options exist only while open and do not say their values. Language is suggested by its words and placed. Country is suggested by a value the page never shows (ca), so it cannot be placed: the person chooses, and the report says entered, not changed.
