# Account, appearance and explicit sign-in

**Question**

Where do people find workspace preferences and how do they stay signed out?

**Options tested**

The prior top bar offered theme switching while Settings lived in the tree.
An anonymous hosted visit immediately started provider authorization.

**What we learned**

Clearing the workspace cookie leaves a separate provider session that may silently
authorize another visit. Initiating authorization requires a deliberate user gesture.

**Current decision**

Anonymous hosted visits land on a sign-in screen. Only choosing sign-in starts AuthKit.
The top-right gear opens Settings including appearance, and the profile opens read-only
account details. Both builds use the identity provider for the same fields (§§18, 23).

**Confidence**

High for the workspace session. External identity provider sessions remain independent.

**Revisit when**

Multiple accounts or explicit provider-wide logout are needed.
