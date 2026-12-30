# Customer Connect Guide

**Status:** draft for Phase 0 test 11 (requirement IG-2, IG-4). **Decision (owner, 30 Dec 2026): for the beta, every customer is connected by hand with us ("assisted connection", Part 2). The self-serve steps in Part 1 stay as the guide the customer follows during that call.** The words in "What the customer reads" are written to go into the app later, in the language files, once Phase 0 has passed. Nothing here is built into the app yet.

**Checked against the real Meta screen:** only the sign-in page (portfolio, Instagram account, optional ad account, and the "Create a business portfolio" choice). The Instagram steps in Part 1 are from memory of the Instagram app and **must be checked on a real phone during test 11**. Meta changes its screens often.

---

## Part 1. What the customer reads

### Connect your Instagram

It takes about 10 minutes. You only do it once. During the beta we do it **with you**, on a short call, so you are never stuck.

**You need**
- An Instagram account set to **Professional** (Business or Creator). Not sure? Step 1 shows you how to check.
- A Facebook login. Meta uses it to confirm the Instagram account is yours. It does not need to be a Facebook page. If you do not have one, or Facebook has restricted yours, tell us before the call. Do not make a new one in a hurry.
- Your phone or computer, signed in to both.

**Step 1. Make sure your Instagram is Professional**
1. Open Instagram and go to your profile.
2. Open the menu, then **Settings**, then **Account type and tools**.
3. If you see **Switch to professional account**, choose it and pick Business. If you see **Switch to personal account**, you are already Professional. Leave it as it is.

**Step 2. Press Connect Instagram**
Choose your business in EM Social AI, then press **Connect Instagram**. A Meta page opens. That is normal. Meta runs the sign-in so we never see your password.

**Step 3. On the Meta page**
1. Sign in with your Facebook login if it asks.
2. Next to **Business portfolio**, choose yours. If you do not have one, choose **Create a business portfolio** and follow Meta's short steps. It is free.
3. Next to **Instagram account**, choose the account you want us to post to.
4. Leave **Ad account** empty. We do not need it.
5. Press **Next**, read what you are allowing, and press the confirm button.

**Step 4. Back in EM Social AI**
You will see your Instagram account with a green "Connected" mark. That is it.

**You are always in control.** You can remove EM Social AI at any time in your Instagram settings, under apps and websites. We will tell you if the connection stops working and show you how to reconnect.

### If something does not look right

| What you see | What to do |
|---|---|
| My Instagram account is not in the list | It is not linked to your business portfolio yet. Do not worry. Press "Get help" and we will walk you through it. |
| Facebook says my account is restricted or I cannot create a portfolio | Please do not create new accounts. Press "Get help". We can connect it with you on a short call. |
| I do not have a Facebook login, or it is restricted | Meta's check needs a working one. Do not create a new account just for this. Press "Get help" and we will look at the options with you, such as adding you to our business portfolio as a partner. |
| The Meta page asks for something that is not on this list | Stop and press "Get help". Do not continue. |
| I pressed Cancel by mistake | Press Connect Instagram again. Nothing was connected. |

---

## Part 2. For us (not shown to customers)

### Do not publish yet
- **Permissions line.** Do not tell customers "EM Social AI cannot read your messages or comments" until we know why Meta adds comment and message permissions to the approval (see `PROJECT_STATUS.md`, Phase 0). IG-3 says we request neither. Check Meta's approval preview and fix it, or change IG-3 and the text.
- **"Get help"** needs a real person and a way to reach us. Decide who, and what hours, before the first customer.

### Assisted connection (default for every beta customer)
1. Book 15 minutes by phone or video. The customer shares their screen.
2. The customer types their own passwords. We never ask for them, and we never ask the customer to read a password or code to us.
3. Walk through Steps 1 to 4. Note the time and every pause.
4. Before the call, ask three things: is the Instagram account Professional, does the owner have a working Facebook login, and is the Instagram account already in a business portfolio. If the answer to the second is no, do not book the call yet. Tell the customer what is needed and why.
5. Never create a Facebook or Instagram account for a customer, and never use a second account to get around a restriction. If Meta blocks the customer, tell them it is Meta's decision and where to appeal.

### Test 11 sheet (a shop owner connects alone)
Give the person only Part 1 and a phone. Do not help unless they ask or are stuck for 2 minutes.

| Record | |
|---|---|
| Who, and what kind of business | |
| Started / finished (minutes) | |
| Already Professional? | |
| Already had a Facebook login? | |
| Already had a business portfolio? | |
| Where did they pause or get confused? (quote them) | |
| Did they finish alone? | |
| Words on our page they did not understand | |
| Meta screens that differed from Part 1 | |

**Decision after 5 people:** if fewer than 4 of 5 finish alone in 15 minutes, keep assisted connection as the default for beta customers and write the missing steps into the guide.

### Facts we have verified (30 Dec 2026)
- The Meta sign-in page for our app asks for a business portfolio and an Instagram account, with an optional ad account. It offers "Create a business portfolio" in the portfolio list.
- Meta states the older direct Instagram sign-in is not available for newer apps. We cannot offer "log in with Instagram only".
- **Tried and failed (30 Dec 2026):** Meta's dialog shows "Sign in with Instagram" when the person is not signed in to Facebook. With `@webidodesigns` (Professional, accepted Instagram Tester) it never came back to our site, on several tries. Do not promise customers an Instagram-only route.
- An Instagram account that is not in any business portfolio cannot be reached (`@puritanical.in` was not offered).

### Open questions for later (not for the beta)
- Ask Meta support whether Instagram-only sign-in can be turned on for our app. Record the answer here.
- Decide what we say to a customer who has no Facebook login and cannot get one. Today the honest answer is: we cannot connect them yet.
