# Sample data (fixtures)

Everything in this directory is **fictional**. Acme AI, Globex Models, Initech Labs and the
harnesses here do not exist, every URL points at example.com, and every quote is invented.

The files follow the same contract as the real `data/` directory and exercise every status,
a stale rule, `not-supported` rules, an `unknown` rule file ("checked, no official statement found")
and several cells with no rule file at all ("not yet researched").

They are used by the unit tests, and by the site itself **only when `data/` does not exist**,
in which case every page shows a "sample data" banner.
