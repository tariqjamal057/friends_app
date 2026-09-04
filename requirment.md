FRIEND LIVE
USER PANEL — FRONTEND SCREEN-BY-SCREEN SPECIFICATION
Figma + Frontend Development Blueprint
Document Version Scope Primary Users
Viewer / User Panel Frontend v1.0 Frontend screens, UI states, navigation, interactions and responsive behavior Viewer / Registered User

Important Scope
Included: User-facing frontend only — authentication, discovery, live viewing, creator profiles, chat, following, private sessions, wallet UI, purchases, notifications, messages, memberships, history, profile and settings.
Excluded: Backend architecture, database schema, REST API specification, payment-provider implementation, streaming infrastructure, admin panel, creator studio and moderation console.
Product direction: Friend Live is positioned as a mainstream social live-streaming platform for friendship, conversation, entertainment, hobbies, gaming, music, learning and community.
Reference usage: Use the reference products only to understand common live-stream interaction patterns. Do not copy branding, assets, exact layouts or adult-oriented content/visual language.
Mentor Recommendation Before Figma
● Design the complete design system before designing individual screens.
● Keep Viewer, Creator and Admin experiences visually related but clearly separated. This document covers Viewer only.
● Create every important screen in Desktop, Tablet and Mobile variants.
● For every screen, design Loading, Empty, Error, Success, Disabled and Permission/Restriction states where applicable.
● Use realistic fictional creators, stream titles, viewer counts and transaction data. Do not use Lorem Ipsum.
● Do not let the frontend freelancer invent new navigation or flows. Freeze the route map and screen IDs first.
● Use a shared Live Room component for public, group and private viewing experiences.
● Treat paid actions as confirmation-driven UX: show price, balance, expected deduction and success/failure state before/after the transaction.
● Build accessibility and responsive behavior into the first Figma version instead of adding it later.
● Instrument the UI with consistent analytics event names after the screen flows are approved.

1. User Panel Information Architecture
   Area Primary navigation Main screens
   Authentication Login / Register / Verification Sign Up, Login, OTP, Forgot Password, Security
   Home Home Personalized feed, live creators, recommendations
   Discover Discover Categories, trending, filters, search
   Live Live Live directory, live room, group room, private session
   Social Following / Messages Following feed, creator profile, conversations, chat
   Wallet Wallet Balance, buy tokens, history, payment result
   Notifications Notifications Activity, live alerts, transaction alerts, system alerts
   Profile Profile My profile, preferences, privacy, security, blocked users
   Memberships Memberships Creator memberships, active plans, benefits
   Help & Safety Help / Safety Help center, report, blocked users, safety controls

2. Global Frontend Shell
   ● Desktop header: logo, search, navigation, wallet balance, notifications, messages and profile menu.
   ● Desktop left navigation: Home, Discover, Live, Following, Messages, Wallet, Notifications and Profile.
   ● Mobile: compact top bar + bottom navigation with Home, Discover, Live, Messages and Profile.
   ● Global components: Avatar, Live Badge, Verified Badge, Follow Button, Token Balance, Notification Badge, Creator Card, Stream Card, Modal, Drawer, Toast, Confirmation Dialog.
   ● Global behavior: preserve scroll position where appropriate, maintain route state, show skeletons during loading, use optimistic updates only for safe social actions.
   ● Global error handling: friendly user message + retry action + non-technical explanation.
   ● Global empty states: illustration/icon + explanation + primary action.
   ● Global accessibility: keyboard focus, semantic labels, visible focus ring, sufficient contrast and reduced-motion support.
3. User Panel Screen List
   Screen ID Screen / Page
   AUTH-01 Sign Up
   AUTH-02 Login
   AUTH-03 OTP / Verification
   AUTH-04 Forgot Password
   AUTH-05 Reset Password
   AUTH-06 Account Security
   HOME-01 Home Feed
   HOME-02 Live Now
   HOME-03 Recommended Creators
   DISC-01 Discover
   DISC-02 Search Results
   DISC-03 Category Results
   DISC-04 Trending
   DISC-05 Filter & Sort
   LIVE-01 Live Directory
   LIVE-02 Public Live Room
   LIVE-03 Paid Group Room
   LIVE-04 Private Voice Session
   LIVE-05 Private Video Session
   LIVE-06 Session End / Summary
   CRE-01 Creator Profile
   CRE-02 Creator Content / Past Lives
   SOC-01 Following Feed
   SOC-02 Followers / Following List
   MSG-01 Messages Inbox
   MSG-02 Conversation / Private Chat
   WAL-01 Wallet Overview
   WAL-02 Buy Tokens
   WAL-03 Purchase Confirmation
   WAL-04 Transaction History
   WAL-05 Payment Result
   NOT-01 Notifications
   MEM-01 Memberships
   MEM-02 Membership Detail
   PRO-01 My Profile
   PRO-02 Edit Profile
   PRO-03 Preferences
   PRO-04 Privacy & Safety
   PRO-05 Blocked Users
   PRO-06 Devices & Sessions
   HELP-01 Help Center
   HELP-02 Report / Safety Dialog
   HELP-03 Support Ticket

4. Detailed Screen Specifications
   AUTH-01 — Sign Up
   SCREEN SPECIFICATION • AUTH-01
   Purpose: Create a viewer account with minimal friction.
   Recommended layout: Centered authentication card; logo and short value proposition at top; social sign-in buttons; email/phone field; password; consent checkbox; optional referral code; primary CTA.
   UI components
   ● Brand/logo
   ● Social login buttons
   ● Email or phone input
   ● Password input with show/hide
   ● Terms and privacy consent
   ● Referral code accordion/input
   ● Create Account CTA
   ● Existing-user Login link
   User interactions
   ● Validate fields on blur and submit
   ● Show password rules
   ● Disable CTA while submitting
   ● Show inline validation
   ● Redirect to verification after successful registration
   Frontend states
   ● Initial
   ● Field validation error
   ● Submitting
   ● Success
   ● Duplicate email/phone
   ● Network error
   Frontend rules
   ● Do not expose technical errors
   ● Keep password rules visible but concise
   ● Do not make referral code mandatory
   ● Consent must be explicit before account creation
   Mentor suggestion: Keep this screen extremely clean. Conversion is more important than decoration; use one strong primary CTA.
   Responsive: Desktop + tablet + mobile. Figma should contain all major states and component variants.

AUTH-02 — Login
SCREEN SPECIFICATION • AUTH-02
Purpose: Allow returning users to securely access the platform.
Recommended layout: Centered auth card with email/phone, password, social login, remember-device option and recovery link.
UI components
● Email/phone
● Password
● Show/hide password
● Remember device
● Login CTA
● Forgot password
● Social login
● Create account link
User interactions
● Submit on button or keyboard
● Preserve entered email after failed attempt
● Show security challenge only when required
Frontend states
● Default
● Invalid credentials
● Rate limited
● 2FA required
● Locked/restricted
● Network error
Frontend rules
● Never reveal whether an account exists through overly specific messages
● Show generic security-safe errors
Mentor suggestion: Add a small trust/security message without making the page feel corporate.
Responsive: Desktop + tablet + mobile. Figma should contain all major states and component variants.

AUTH-03 — OTP / Verification
SCREEN SPECIFICATION • AUTH-03
Purpose: Verify email or phone after registration or sensitive actions.
Recommended layout: Minimal verification card with six-digit code, destination summary, resend countdown and change destination option.
UI components
● OTP input
● Countdown
● Resend CTA
● Change email/phone
● Verification status
User interactions
● Auto-advance between OTP cells
● Paste full code support
● Auto-submit when complete
● Resend after cooldown
Frontend states
● Waiting
● Invalid OTP
● Expired OTP
● Verified
● Too many attempts
Frontend rules
● Disable repeated requests
● Show retry path
● Do not reveal sensitive contact details
Mentor suggestion: Design OTP as a single reusable component for registration, login security and high-risk actions.
Responsive: Desktop + tablet + mobile. Figma should contain all major states and component variants.

AUTH-04 — Forgot Password
SCREEN SPECIFICATION • AUTH-04
Purpose: Start secure account recovery.
Recommended layout: Centered recovery card with email/phone field and recovery CTA.
UI components
● Email/phone input
● Submit CTA
● Back to login
● Success message
User interactions
● Validate input
● Show generic success message
● Allow retry
Frontend states
● Default
● Invalid format
● No matching account message kept generic
● Rate limited
● Success
Frontend rules
● Do not disclose account existence
● Provide clear next step
Mentor suggestion: Keep recovery friction low but make security messaging consistent with Login.
Responsive: Desktop + tablet + mobile. Figma should contain all major states and component variants.

AUTH-05 — Reset Password
SCREEN SPECIFICATION • AUTH-05
Purpose: Allow a verified user to create a new password.
Recommended layout: Centered form with new password, confirm password and password-strength indicator.
UI components
● New password
● Confirm password
● Strength indicator
● Show/hide
● Save CTA
User interactions
● Live password strength
● Confirm match
● Submit after validation
Frontend states
● Default
● Weak password
● Mismatch
● Submitting
● Success
Frontend rules
● Require strong password
● Invalidate old sensitive sessions when appropriate from UX perspective
Mentor suggestion: Use a simple strength indicator rather than a complicated password meter.
Responsive: Desktop + tablet + mobile. Figma should contain all major states and component variants.

AUTH-06 — Account Security
SCREEN SPECIFICATION • AUTH-06
Purpose: Give users a clear view of security settings.
Recommended layout: Settings page with security cards and recent-login/device section.
UI components
● Password change
● 2FA/MFA option
● Active devices
● Login history summary
● Logout other devices
User interactions
● Open security subflows
● Confirm sensitive actions
● Show last active time/device
Frontend states
● Normal
● Re-authentication required
● No devices
● Action success/error
Frontend rules
● Sensitive actions require confirmation
● Never display secrets
Mentor suggestion: This page builds trust; keep it simple and explain why each security control matters.
Responsive: Desktop + tablet + mobile. Figma should contain all major states and component variants.

HOME-01 — Home Feed
SCREEN SPECIFICATION • HOME-01
Purpose: Primary viewer landing experience showing relevant live content and social discovery.
Recommended layout: Header + left navigation on desktop; main content uses hero live section, horizontal creator rows, live grid, recommended categories and continue-watching/recent sections.
UI components
● Search
● Hero live card
● Live Now carousel
● Creator cards
● Category chips
● Recommended streams
● Following preview
● Recently viewed
● See all links
User interactions
● Open room
● Follow creator
● Mute preview audio
● Horizontal carousel scroll
● Open category
● Open creator profile
Frontend states
● Skeleton
● No live streams
● Personalized content available
● New user cold-start
● Network retry
Frontend rules
● Avoid overwhelming first-time users
● Use clear section hierarchy
● Do not autoplay audio without explicit user action
Mentor suggestion: Make Home visually strong. The first screen should communicate the product in 3 seconds: who is live, why I should watch and how I can discover more.
Responsive: Desktop + tablet + mobile. Figma should contain all major states and component variants.

HOME-02 — Live Now
SCREEN SPECIFICATION • HOME-02
Purpose: Show currently active creators in a dedicated real-time directory.
Recommended layout: Title + filters + responsive live card grid.
UI components
● Live cards
● Viewer count
● Category
● Language
● Verified badge
● Follow button
● Filter chips
● Sort
User interactions
● Open room
● Follow/unfollow
● Filter
● Sort
● Load more/infinite scroll
Frontend states
● Loading
● No active streams
● Filtered empty
● Network error
Frontend rules
● Use consistent card aspect ratio
● Show live status prominently
● Avoid misleading stale viewer counts
Mentor suggestion: Use a strong LIVE indicator and keep metadata compact.
Responsive: Desktop + tablet + mobile. Figma should contain all major states and component variants.

HOME-03 — Recommended Creators
SCREEN SPECIFICATION • HOME-03
Purpose: Help users discover creators they may enjoy.
Recommended layout: Sectioned card layout with personalized and category-based recommendations.
UI components
● Creator cards
● Follow
● Category
● Short bio
● Language
● Activity indicator
User interactions
● Follow
● Open profile
● Open live room if active
● Refresh recommendations
Frontend states
● Loading
● No recommendations
● Cold-start recommendations
● Error
Frontend rules
● Never make recommendation UI look like sponsored content unless explicitly labeled
Mentor suggestion: Provide a reason label such as 'Because you watched gaming' or 'Popular in your language' when appropriate.
Responsive: Desktop + tablet + mobile. Figma should contain all major states and component variants.

DISC-01 — Discover
SCREEN SPECIFICATION • DISC-01
Purpose: Central discovery hub for categories, topics and creators.
Recommended layout: Large search bar followed by category grid, trending topics, live creators and curated collections.
UI components
● Search
● Category cards
● Topic chips
● Trending creators
● Curated rows
● Live status
User interactions
● Open category
● Search
● Open creator
● Open live room
Frontend states
● Loading
● Empty
● No live creators
● Error
Frontend rules
● Keep discovery modular so new categories can be added without redesigning the page
Mentor suggestion: Design reusable content shelves; this will help marketing add new collections later.
Responsive: Desktop + tablet + mobile. Figma should contain all major states and component variants.

DISC-02 — Search Results
SCREEN SPECIFICATION • DISC-02
Purpose: Return creators, live streams and categories for a query.
Recommended layout: Search header + tabs for Creators, Live, Categories and optionally Posts/Clips.
UI components
● Search input
● Tabs
● Result cards
● Filters
● Recent searches
● Clear history
User interactions
● Submit search
● Switch tabs
● Follow creator
● Open result
● Clear recent search
Frontend states
● Initial
● Searching
● No results
● Partial results
● Error
Frontend rules
● Debounce search input
● Keep result order stable during pagination
Mentor suggestion: Add a useful no-result state with suggested categories and popular creators.
Responsive: Desktop + tablet + mobile. Figma should contain all major states and component variants.

DISC-03 — Category Results
SCREEN SPECIFICATION • DISC-03
Purpose: Display streams and creators for a selected category.
Recommended layout: Category header with description, featured live creators, stream grid and filter/sort controls.
UI components
● Category banner
● Description
● Live grid
● Creator row
● Filters
● Sort
User interactions
● Open room
● Follow
● Filter
● Sort
Frontend states
● Loading
● No live streams
● No creators
● Error
Frontend rules
● Category title and filters remain visible while scrolling
Mentor suggestion: Use category color/accent sparingly to create identity without changing the core design system.
Responsive: Desktop + tablet + mobile. Figma should contain all major states and component variants.

DISC-04 — Trending
SCREEN SPECIFICATION • DISC-04
Purpose: Show what is currently popular on the platform.
Recommended layout: Trending header + ranked live creators, topics and streams.
UI components
● Ranked cards
● Viewer count
● Growth/trending indicator
● Category
● Creator info
User interactions
● Open room
● Open creator
● Follow
● See all
Frontend states
● Loading
● Empty
● Error
Frontend rules
● Clearly define 'trending' as a product concept; do not imply real-time ranking accuracy if delayed
Mentor suggestion: A numbered top-10 module can create a strong discovery loop.
Responsive: Desktop + tablet + mobile. Figma should contain all major states and component variants.

DISC-05 — Filter & Sort
SCREEN SPECIFICATION • DISC-05
Purpose: Provide advanced discovery controls without cluttering main screens.
Recommended layout: Desktop dropdown/sidebar; mobile bottom-sheet filter.
UI components
● Category
● Language
● Region
● Live status
● Price/session type
● Sort by popularity/recent
User interactions
● Select multiple filters
● Apply
● Reset
● Save recent filter state
Frontend states
● Default
● Active filters
● No matching results
Frontend rules
● Show active filter count
● Persist filters during back navigation
Mentor suggestion: Use a bottom sheet on mobile instead of a full page.
Responsive: Desktop + tablet + mobile. Figma should contain all major states and component variants.

LIVE-01 — Live Directory
SCREEN SPECIFICATION • LIVE-01
Purpose: Dedicated live-stream browsing page.
Recommended layout: Full-width directory with tabs such as All, Following, Trending and Categories.
UI components
● Tabs
● Live cards
● Filters
● Pagination/infinite scroll
● Search
User interactions
● Open room
● Follow
● Filter
● Switch tabs
Frontend states
● Loading
● Empty
● Error
● Refreshing
Frontend rules
● Maintain consistent room-card design with Home
Mentor suggestion: This should become the main destination when users click the global Live navigation.
Responsive: Desktop + tablet + mobile. Figma should contain all major states and component variants.

LIVE-02 — Public Live Room
SCREEN SPECIFICATION • LIVE-02
Purpose: Main real-time viewing experience for a free public stream.
Recommended layout: Desktop: large video player left/center, live chat right, creator/session header, action bar and related creators below. Mobile: video top, collapsible chat/action sheets.
UI components
● Video player
● Creator header
● Live badge
● Viewer count
● Follow
● Share
● Like/react
● Gift/tip CTA
● Chat
● Pinned message
● Report
● More menu
● Related creators
User interactions
● Play/pause
● Fullscreen
● Mute/unmute
● Quality
● Follow
● React
● Send chat
● Gift/tip
● Share
● Report
● Leave
Frontend states
● Connecting
● Live
● Reconnecting
● Stream ended
● Creator offline
● Chat unavailable
● Moderation message
Frontend rules
● Never autoplay audio
● Show connection quality state
● Keep safety/report accessible
● Prevent duplicate tip/gift submission
Mentor suggestion: This is the most important reusable screen. Build it as a flexible shell that supports different monetization modes.
Responsive: Desktop + tablet + mobile. Figma should contain all major states and component variants.

LIVE-03 — Paid Group Room
SCREEN SPECIFICATION • LIVE-03
Purpose: Allow viewers to preview and join a paid group live session.
Recommended layout: Room preview with creator information, session description, participant count, price, wallet balance and Join CTA.
UI components
● Preview image/video
● Creator info
● Price
● Wallet balance
● Join CTA
● Room rules
● Participant limit/status
● Report
User interactions
● Open preview
● Confirm purchase
● Join room
● Cancel
● Buy tokens if balance insufficient
Frontend states
● Available
● Sold out/full
● Insufficient balance
● Payment processing
● Payment failed
● Joined
● Session ended
Frontend rules
● Show final token price before confirmation
● Do not charge twice on retries
● Make refund/exit messaging clear
Mentor suggestion: Use a confirmation modal before any token deduction; users should never wonder what they paid for.
Responsive: Desktop + tablet + mobile. Figma should contain all major states and component variants.

LIVE-04 — Private Voice Session
SCREEN SPECIFICATION • LIVE-04
Purpose: Viewer-facing UI for a private one-to-one voice conversation.
Recommended layout: Pre-session creator card + price/rate summary; then full-screen call interface with compact creator profile and controls.
UI components
● Creator card
● Rate/price
● Estimated/minimum cost
● Wallet balance
● Start/request CTA
● Call timer
● Mute
● Speaker
● End
● Report
User interactions
● Request session
● Accept/confirm payment
● Mute
● Speaker
● End session
● Reconnect
Frontend states
● Requesting
● Waiting for creator
● Connecting
● Connected
● Reconnecting
● Ended
● Declined
● Unavailable
Frontend rules
● Timer must be highly visible
● Show billing model clearly
● Warn when balance is low
Mentor suggestion: Billing transparency is critical. Make the rate and current usage visible during the session.
Responsive: Desktop + tablet + mobile. Figma should contain all major states and component variants.

LIVE-05 — Private Video Session
SCREEN SPECIFICATION • LIVE-05
Purpose: Viewer-facing UI for a private one-to-one video conversation.
Recommended layout: Video-focused call interface with remote creator video, local preview, call controls and session/billing status.
UI components
● Remote video
● Local preview
● Call timer
● Mute
● Camera toggle
● Speaker
● Switch camera if supported
● End
● Report
● Connection indicator
User interactions
● Accept/request
● Toggle camera
● Mute
● Fullscreen
● End
● Reconnect
Frontend states
● Connecting
● Connected
● Poor network
● Camera denied
● Microphone denied
● Reconnecting
● Ended
Frontend rules
● Handle device permissions gracefully
● Never expose raw device errors
● Show fallback state if video unavailable
Mentor suggestion: Design a polished call experience, but keep controls minimal and obvious.
Responsive: Desktop + tablet + mobile. Figma should contain all major states and component variants.

LIVE-06 — Session End / Summary
SCREEN SPECIFICATION • LIVE-06
Purpose: Close a live or private session cleanly and give the viewer useful next actions.
Recommended layout: Centered summary card or side panel with session duration, creator, transaction summary when applicable and follow/review actions.
UI components
● Creator avatar
● Duration
● Token/payment summary
● Follow
● Rate/feedback
● Report
● Return home
● View creator
User interactions
● Follow
● Submit feedback
● Open history
● Return to room/home
Frontend states
● Completed
● Payment pending
● Refund/review required
● Error
Frontend rules
● Do not show sensitive payment details beyond what the user needs
Mentor suggestion: Use this as a retention screen: follow creator, view another live stream or return to personalized Home.
Responsive: Desktop + tablet + mobile. Figma should contain all major states and component variants.

CRE-01 — Creator Profile
SCREEN SPECIFICATION • CRE-01
Purpose: Show a creator's identity, community information and current availability.
Recommended layout: Profile header with avatar, verification badge, bio, follow CTA, live status, social stats, action buttons and content tabs.
UI components
● Avatar
● Verification
● Name
● Bio
● Follow
● Message
● Live status
● Followers
● Categories
● Languages
● Tabs
User interactions
● Follow/unfollow
● Open live
● Message if allowed
● Share
● Report/block
Frontend states
● Loading
● Live
● Offline
● Restricted
● Not found
Frontend rules
● Respect creator privacy settings
● Hide actions that the viewer is not permitted to use
Mentor suggestion: Make the creator profile a strong conversion point from visitor to follower.
Responsive: Desktop + tablet + mobile. Figma should contain all major states and component variants.

CRE-02 — Creator Content / Past Lives
SCREEN SPECIFICATION • CRE-02
Purpose: Show public past content or replays available to the viewer.
Recommended layout: Creator header + content grid/list with filters.
UI components
● Replay cards
● Date
● Category
● Duration
● Thumbnail
● Privacy/availability badge
User interactions
● Open replay
● Filter
● Share
● Save/favorite if enabled
Frontend states
● Loading
● No content
● Content unavailable
Frontend rules
● Do not show private/restricted content
Mentor suggestion: Use consistent media-card components across the entire product.
Responsive: Desktop + tablet + mobile. Figma should contain all major states and component variants.

SOC-01 — Following Feed
SCREEN SPECIFICATION • SOC-01
Purpose: Show content from creators the viewer follows.
Recommended layout: Header + live creators row + recent activity/content feed.
UI components
● Following live row
● Creator cards
● Activity cards
● Sort/filter
User interactions
● Open live
● Open creator
● Unfollow
● Refresh
Frontend states
● New user empty
● No creators live
● No recent activity
● Error
Frontend rules
● Explain empty state with 'Discover creators' CTA
Mentor suggestion: This page should feel more personal than Home; prioritize followed creators.
Responsive: Desktop + tablet + mobile. Figma should contain all major states and component variants.

SOC-02 — Followers / Following List
SCREEN SPECIFICATION • SOC-02
Purpose: Allow users to manage their social relationships.
Recommended layout: Tabbed list: Following and optionally Followers, with search and user cards.
UI components
● User avatar
● Name
● Verification
● Live status
● Follow state
● Search
User interactions
● Follow/unfollow
● Open profile
● Search
Frontend states
● Loading
● Empty
● Error
Frontend rules
● Use optimistic follow/unfollow with rollback on failure
Mentor suggestion: Keep this screen lightweight; users should be able to manage relationships quickly.
Responsive: Desktop + tablet + mobile. Figma should contain all major states and component variants.

MSG-01 — Messages Inbox
SCREEN SPECIFICATION • MSG-01
Purpose: Show private conversations and unread message counts.
Recommended layout: Two-column desktop inbox; mobile conversation list.
UI components
● Search
● Conversation list
● Avatar
● Online/live status
● Last message
● Timestamp
● Unread badge
● Pinned
User interactions
● Open conversation
● Search
● Mark read
● Delete/archive if enabled
Frontend states
● Loading
● No messages
● Search empty
● Error
Frontend rules
● Unread count must update in real time where possible
Mentor suggestion: Keep message list visually calm; do not overuse colors or badges.
Responsive: Desktop + tablet + mobile. Figma should contain all major states and component variants.

MSG-02 — Conversation / Private Chat
SCREEN SPECIFICATION • MSG-02
Purpose: Provide one-to-one messaging between users and creators where allowed.
Recommended layout: Chat header + message timeline + composer; optional creator availability panel.
UI components
● Messages
● Emoji picker
● Text composer
● Send
● Attachment control if enabled
● Report/block
● Timestamp
● Read state
User interactions
● Send
● Reply
● Emoji
● Report
● Block
● Scroll to unread
● Load older messages
Frontend states
● Sending
● Sent
● Failed
● Offline
● Blocked
● Conversation restricted
Frontend rules
● Rate-limit rapid sending
● Prevent unsafe file types
● Show failed-message retry
Mentor suggestion: Start with text + emoji. Add attachments only after moderation and storage rules are stable.
Responsive: Desktop + tablet + mobile. Figma should contain all major states and component variants.

WAL-01 — Wallet Overview
SCREEN SPECIFICATION • WAL-01
Purpose: Show available token balance and wallet activity.
Recommended layout: Wallet header with large balance card, Buy Tokens CTA, transaction summary and recent activity.
UI components
● Balance card
● Buy tokens
● Recent transactions
● Pending/refunded status
● Help link
User interactions
● Buy
● View history
● Open transaction detail
Frontend states
● Loading
● Zero balance
● Normal
● Error
Frontend rules
● Never rely on client-side balance calculations
● Always display server-confirmed balance
Mentor suggestion: Use strong numeric hierarchy. Wallet should feel trustworthy and easy to understand.
Responsive: Desktop + tablet + mobile. Figma should contain all major states and component variants.

WAL-02 — Buy Tokens
SCREEN SPECIFICATION • WAL-02
Purpose: Allow the viewer to select a token package.
Recommended layout: Package cards in a clean grid with price, token quantity, bonus and popular badge.
UI components
● Package cards
● Currency price
● Token quantity
● Bonus
● Popular badge
● Payment method summary
● Purchase CTA
User interactions
● Select package
● Open payment
● Change package
Frontend states
● Loading
● Selected
● Payment unavailable
● Purchase disabled
Frontend rules
● Clearly distinguish paid tokens from promotional bonus tokens
Mentor suggestion: Avoid too many packages. Start with 4–6 well-tested options.
Responsive: Desktop + tablet + mobile. Figma should contain all major states and component variants.

WAL-03 — Purchase Confirmation
SCREEN SPECIFICATION • WAL-03
Purpose: Confirm the final purchase before payment.
Recommended layout: Modal or dedicated confirmation page showing package, price, taxes/fees if applicable, payment method and final CTA.
UI components
● Package summary
● Token quantity
● Price
● Payment method
● Terms
● Confirm Purchase
● Cancel
User interactions
● Confirm
● Cancel
● Change payment method
Frontend states
● Ready
● Processing
● Success
● Failed
● Cancelled
Frontend rules
● Show exact amount before final action
● Prevent accidental double-click
Mentor suggestion: This is a trust screen. Make the final amount visually dominant.
Responsive: Desktop + tablet + mobile. Figma should contain all major states and component variants.

WAL-04 — Transaction History
SCREEN SPECIFICATION • WAL-04
Purpose: Let users review token purchases and wallet movements.
Recommended layout: Filterable transaction table/list with date, type, amount, status and detail drawer.
UI components
● Tabs/filters
● Transaction rows
● Status badges
● Date range
● Search
● Detail drawer
User interactions
● Filter
● Search
● Open detail
● Load more
Frontend states
● Loading
● Empty
● Error
Frontend rules
● Use clear positive/negative signs and status labels
● Avoid ambiguous terminology
Mentor suggestion: Use a compact table on desktop and transaction cards on mobile.
Responsive: Desktop + tablet + mobile. Figma should contain all major states and component variants.

WAL-05 — Payment Result
SCREEN SPECIFICATION • WAL-05
Purpose: Clearly communicate whether a purchase succeeded or failed.
Recommended layout: Centered success/failure state with transaction reference, updated balance and next action.
UI components
● Status icon
● Message
● Updated balance
● Transaction reference
● View history
● Retry
User interactions
● Retry failed payment
● View wallet
● Return home
Frontend states
● Success
● Pending
● Failed
● Cancelled
Frontend rules
● Do not promise instant balance update if provider confirmation is asynchronous
Mentor suggestion: A clean success state reduces support tickets; include the transaction reference.
Responsive: Desktop + tablet + mobile. Figma should contain all major states and component variants.

NOT-01 — Notifications
SCREEN SPECIFICATION • NOT-01
Purpose: Central activity center for user alerts.
Recommended layout: Notification list grouped by Today, Earlier or event type, with read/unread states.
UI components
● Notification rows
● Unread dot
● Event icon
● Timestamp
● Mark all read
● Filters
User interactions
● Open notification
● Mark read
● Mark all read
● Filter
Frontend states
● Loading
● Empty
● Error
Frontend rules
● Deep-link notification to the correct destination
● Keep unread state visually obvious
Mentor suggestion: Group notifications intelligently to avoid notification fatigue.
Responsive: Desktop + tablet + mobile. Figma should contain all major states and component variants.

MEM-01 — Memberships
SCREEN SPECIFICATION • MEM-01
Purpose: Show memberships the viewer has joined and discover available memberships.
Recommended layout: Active memberships first, followed by recommended creator memberships.
UI components
● Membership cards
● Creator
● Plan name
● Price
● Renewal date
● Benefits
● Status
User interactions
● Open membership
● Manage
● Discover creator
Frontend states
● Loading
● No memberships
● Expired
● Error
Frontend rules
● Show renewal status clearly
● Provide cancellation/manage action where applicable
Mentor suggestion: Keep memberships separate from wallet so users understand recurring benefits.
Responsive: Desktop + tablet + mobile. Figma should contain all major states and component variants.

MEM-02 — Membership Detail
SCREEN SPECIFICATION • MEM-02
Purpose: Show the benefits and current status of a creator membership.
Recommended layout: Creator header + plan summary + benefits + renewal/payment information + manage CTA.
UI components
● Creator
● Plan
● Benefits
● Price
● Renewal
● Status
● Manage/cancel
User interactions
● Join
● Manage
● Cancel
● Open creator
Frontend states
● Available
● Active
● Expired
● Payment failed
Frontend rules
● Confirmation required for cancellation
● Do not hide recurring pricing
Mentor suggestion: Use a simple comparison-style benefit presentation; avoid dense text.
Responsive: Desktop + tablet + mobile. Figma should contain all major states and component variants.

PRO-01 — My Profile
SCREEN SPECIFICATION • PRO-01
Purpose: Viewer's personal profile and social identity.
Recommended layout: Profile header with avatar, display name, bio, interests and privacy-aware public information.
UI components
● Avatar
● Display name
● Username
● Bio
● Interests
● Language
● Profile visibility
● Edit CTA
User interactions
● Edit
● View public profile
● Share
● Open settings
Frontend states
● Loading
● Default profile
● Incomplete profile
Frontend rules
● Do not expose private account fields publicly
Mentor suggestion: Encourage profile completion with a subtle progress indicator.
Responsive: Desktop + tablet + mobile. Figma should contain all major states and component variants.

PRO-02 — Edit Profile
SCREEN SPECIFICATION • PRO-02
Purpose: Allow the user to update profile information.
Recommended layout: Form-based profile editor with avatar upload and preview.
UI components
● Avatar upload
● Display name
● Username
● Bio
● Interests
● Language
● Save
User interactions
● Upload/crop
● Validate username
● Save
● Cancel
Frontend states
● Saving
● Success
● Validation error
● Upload error
Frontend rules
● Validate file type/size
● Prevent invalid usernames
● Warn about unsaved changes
Mentor suggestion: Keep profile editing short; move advanced preferences to Preferences.
Responsive: Desktop + tablet + mobile. Figma should contain all major states and component variants.

PRO-03 — Preferences
SCREEN SPECIFICATION • PRO-03
Purpose: Control experience and notification preferences.
Recommended layout: Settings list grouped into Notifications, Appearance, Language, Playback and Discovery.
UI components
● Toggle controls
● Select fields
● Notification preferences
● Language
● Autoplay
● Quality preference
User interactions
● Toggle
● Select
● Save automatically where safe
Frontend states
● Default
● Saving
● Saved
● Error
Frontend rules
● Explain settings with short helper text
Mentor suggestion: Use grouped settings rather than one giant form.
Responsive: Desktop + tablet + mobile. Figma should contain all major states and component variants.

PRO-04 — Privacy & Safety
SCREEN SPECIFICATION • PRO-04
Purpose: Give viewers control over privacy and safety settings.
Recommended layout: Safety settings grouped into visibility, interaction, blocking and reporting.
UI components
● Profile visibility
● Message permissions
● Online status
● Block/report settings
● Safety education
User interactions
● Change setting
● Open blocked users
● Report
● Confirm sensitive changes
Frontend states
● Default
● Restricted
● Saving
● Saved
● Error
Frontend rules
● Make privacy choices understandable
● Avoid legal jargon
Mentor suggestion: This should be easy to find from Profile and from the Live Room overflow menu.
Responsive: Desktop + tablet + mobile. Figma should contain all major states and component variants.

PRO-05 — Blocked Users
SCREEN SPECIFICATION • PRO-05
Purpose: Manage users the viewer has blocked.
Recommended layout: Simple searchable list with avatar, name and unblock action.
UI components
● Search
● Blocked user rows
● Unblock CTA
● Empty state
User interactions
● Search
● Unblock
● Open profile if permitted
Frontend states
● Loading
● Empty
● Error
Frontend rules
● Confirm unblock only if necessary; action should be easy to reverse
Mentor suggestion: Keep the screen intentionally simple.
Responsive: Desktop + tablet + mobile. Figma should contain all major states and component variants.

PRO-06 — Devices & Sessions
SCREEN SPECIFICATION • PRO-06
Purpose: Show active login sessions and allow the viewer to sign out old devices.
Recommended layout: Security list with device type, approximate location label, last active time and current-device badge.
UI components
● Device rows
● Browser/OS icon
● Last active
● Current badge
● Logout device
User interactions
● Logout device
● Logout all other devices
● Refresh
Frontend states
● Loading
● No other devices
● Action success
● Error
Frontend rules
● Do not show precise location
● Require confirmation for global logout
Mentor suggestion: Security pages should use neutral language and clear action hierarchy.
Responsive: Desktop + tablet + mobile. Figma should contain all major states and component variants.

HELP-01 — Help Center
SCREEN SPECIFICATION • HELP-01
Purpose: Provide self-service help before the user opens a support request.
Recommended layout: Search-first help page with popular articles, categories and contact support CTA.
UI components
● Search
● Popular topics
● Category cards
● Article cards
● Contact support
User interactions
● Search article
● Open article
● Create support ticket
Frontend states
● Loading
● No results
● Error
Frontend rules
● Show relevant help based on current context when possible
Mentor suggestion: A good Help Center reduces support workload for you and your freelancers/operations team.
Responsive: Desktop + tablet + mobile. Figma should contain all major states and component variants.

HELP-02 — Report / Safety Dialog
SCREEN SPECIFICATION • HELP-02
Purpose: Allow a user to report a creator, stream, message or user.
Recommended layout: Modal/drawer with target summary, report categories, optional description and submit CTA.
UI components
● Target preview
● Reason list
● Description
● Submit
● Cancel
User interactions
● Select reason
● Submit
● Cancel
Frontend states
● Default
● Validation
● Submitting
● Success
● Already reported
Frontend rules
● Do not expose reporter identity
● Show confirmation and safety guidance
Mentor suggestion: Use the same report component across Live Room, Profile and Messaging.
Responsive: Desktop + tablet + mobile. Figma should contain all major states and component variants.

HELP-03 — Support Ticket
SCREEN SPECIFICATION • HELP-03
Purpose: Allow users to create and track a support request.
Recommended layout: Support form with category, subject, description, optional reference ID and ticket history.
UI components
● Category
● Subject
● Description
● Attachment if enabled
● Submit
● Ticket history
User interactions
● Create
● View ticket
● Reply if enabled
Frontend states
● Draft
● Submitting
● Submitted
● Error
● No tickets
Frontend rules
● Prevent sensitive information in attachments
● Show ticket status clearly
Mentor suggestion: Start with a simple support workflow; complex helpdesk functionality belongs in Admin.
Responsive: Desktop + tablet + mobile. Figma should contain all major states and component variants.

5. Cross-Screen Frontend Component Library
   Component Used on Required variants
   Creator Card Home, Discover, Live, Profile Live, Offline, Verified, Following, Compact
   Live Room Shell Public, Group, Private Public, Paid, Voice, Video, Reconnecting, Ended
   Wallet Balance Header, Wallet, Purchase Normal, Low balance, Loading
   Token Package Card Buy Tokens Default, Selected, Popular, Disabled
   Notification Item Notifications, Header Unread, Read, Action required
   Chat Message Live Room, Private Chat Own, Other, System, Failed, Moderated
   User Avatar Nearly all screens Default, Online, Live, Verified, Small/Medium/Large
   Modal / Bottom Sheet Purchase, Report, Filters Confirm, Form, Information, Warning
   Toast Global Success, Error, Warning, Info
   Skeleton All async pages Card, List, Table, Profile, Room
   Empty State All lists No content, No results, No history, Error
   Status Badge Streams, Wallet, Membership Live, Pending, Success, Failed, Expired, Restricted

6. Responsive Design Rules
   ● Desktop: persistent navigation, multi-column layouts and side panels.
   ● Tablet: collapse secondary navigation and reduce card columns.
   ● Mobile: bottom navigation, single-column content, bottom sheets for filters/actions and collapsible chat in Live Room.
   ● Live Room mobile: video remains primary; chat and actions become sheets/drawers.
   ● Tables become stacked cards on mobile where horizontal scrolling would hurt usability.
   ● Never allow critical CTA buttons to disappear below an unpredictable scroll area.
   ● Use touch targets of approximately 44px or larger.
   ● Support portrait mobile first for live viewing; landscape can be supported for full-screen video.
   ● Maintain consistent spacing and typography tokens across breakpoints.
7. Frontend State Specification
   State What the user sees Required behavior
   Loading Skeletons matching final layout Do not shift page layout excessively
   Empty Friendly explanation + primary CTA Tell user what to do next
   Error Short message + Retry Never show raw API errors
   Offline Connection banner / inline status Preserve unsent safe drafts where possible
   Processing Disabled action + progress indicator Prevent duplicate actions
   Success Confirmation + next action Move user forward
   Restricted Explanation + alternative action Respect permissions/privacy
   Session ended Clear end-state + creator/next-content CTA Return user gracefully

8. Recommended User Navigation Flow
9. New User: Sign Up → Verification → Home → Discover/Live → Creator Profile → Live Room
10. Returning User: Login → Home → Following/Live → Live Room
11. Discovery: Home → Search/Discover → Creator Profile → Follow → Live Room
12. Paid Group: Live Room Preview → Purchase Confirmation → Join Room → Session End → Wallet History
13. Private Call: Creator Profile → Voice/Video Request → Confirmation → Waiting → Session → Session Summary
14. Wallet: Header Wallet → Buy Tokens → Package → Purchase Confirmation → Payment Result → Wallet Overview
15. Safety: Live Room/Profile/Message → Report → Reason → Submit → Confirmation
16. Support: Profile → Help Center → Article → Support Ticket
17. Frontend Acceptance Checklist
    ● Every screen in the Screen List exists as a Figma frame and frontend route.
    ● Every screen has desktop and mobile layouts.
    ● All primary buttons have hover, active, disabled and loading states.
    ● All forms have validation, error and success states.
    ● All lists have loading, empty and error states.
    ● All paid actions show a clear final amount/token deduction before confirmation.
    ● Live Room supports connecting, reconnecting and ended states.
    ● Private voice/video screens support device permission failure states.
    ● Chat supports sending, failed and moderation states.
    ● Navigation works through direct URLs, browser back/forward and refresh.
    ● No screen depends on hard-coded sample data in production frontend.
    ● Accessibility checks are performed before delivery.
    ● Responsive layouts are tested on common desktop, tablet and mobile widths.
    ● No console errors, broken images or layout overflow remain at handoff.
18. Freelancer Handoff — What You Should Give the Frontend Freelancer
    Deliverable Expected output
    Figma All approved screens + components + variants + responsive frames
    Frontend Working Viewer/User Panel routes and reusable components
    Responsive Desktop, tablet and mobile behavior
    State handling Loading, empty, error, success, restricted and offline states
    Navigation Exact route map implemented
    Forms Validation and UX states implemented
    Live UI Public, paid group and private session interfaces
    Wallet UI Balance, package selection, confirmation, history and results
    Messaging Inbox + conversation UI with moderation states
    Quality No broken layouts, console errors or placeholder content
    Handoff README, environment requirements, component documentation and known limitations

19. Mentor Recommendation — MVP User Panel
    Do not build all 42+ screens at the same time. For your first paid delivery, I recommend freezing the following P0 screens first:
    ● AUTH-01 Sign Up
    ● AUTH-02 Login
    ● AUTH-03 Verification
    ● HOME-01 Home Feed
    ● DISC-01 Discover
    ● DISC-02 Search Results
    ● LIVE-01 Live Directory
    ● LIVE-02 Public Live Room
    ● LIVE-03 Paid Group Room
    ● CRE-01 Creator Profile
    ● SOC-01 Following Feed
    ● MSG-01 Messages Inbox
    ● MSG-02 Conversation
    ● WAL-01 Wallet Overview
    ● WAL-02 Buy Tokens
    ● WAL-03 Purchase Confirmation
    ● WAL-04 Transaction History
    ● NOT-01 Notifications
    ● PRO-01 My Profile
    ● PRO-02 Edit Profile
    ● PRO-04 Privacy & Safety
    ● HELP-02 Report / Safety Dialog
20. Mentor Advice for Managing Freelancers
    ● Give the UI/UX freelancer only the screen IDs and approved flows first. Do not let them redesign the business flow while designing.
    ● Give the frontend freelancer the approved Figma plus the exact Screen ID list. Every route should map to a Screen ID.
    ● Create a simple status board: Not Started → In Design → Design Approved → In Development → QA → Client Approved.
    ● Do not accept 'screen completed' as a milestone. Accept it only when responsive states, validation, loading, error and interaction states are completed.
    ● Ask freelancers to use reusable components rather than creating each card/button separately.
    ● Keep wallet/payment UI under your control. Changes to pricing, token display or confirmation flow should be reviewed by you before implementation.
    ● Keep Live Room architecture reusable. Public, paid group and private calls should share a common visual language.
    ● Maintain one master Figma file and one master screen specification. Avoid multiple freelancers creating conflicting versions.
    ● For every delivered screen, compare against the specification by Screen ID instead of judging only by visual appearance.
21. Final Frontend Definition of Done
    ● All approved User Panel screens are implemented.
    ● All routes and navigation are connected.
    ● All responsive breakpoints are verified.
    ● All major UI states are implemented.
    ● All reusable components are documented.
    ● All forms have validation and error handling.
    ● Live Room states are complete.
    ● Wallet and purchase confirmation UX is complete.
    ● Messaging and notification states are complete.
    ● Privacy, report and block flows are complete.
    ● Accessibility basics are verified.
    ● Browser testing is completed.
    ● No placeholder content remains.
    ● Frontend build succeeds without errors.
    ● The freelancer provides source code and setup/handoff documentation.
