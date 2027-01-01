# Proposal: Add and remove Product Owners (add-product-owners)

## Why

The server makes the first Product Owner from two settings, and only while there is none. A second one could only be added by hand in the database, which is closed to the outside and where one typing mistake touches real accounts. On January 1, 2027 Mark asked how to add one, looked at samples of a page for it and said to build it.

This changes a rule of `add-auth`: "Product Owner accounts SHALL NOT be creatable through any sign-up or invite page". Now another Product Owner can invite one. Signing up still never makes one.

## Who it is for

Product Owners.

## What Changes

- **A page "Product owners"** in the menu of a Product Owner. It lists who they are, who added them, open invites, and the history.
- **Inviting**: an email address and your own sign-in code. The invited person opens the link, types their name, chooses a password, and sets up their own sign-in code before anything opens.
- **An open invite** can be sent again, or cancelled.
- **Removing**: asks first and needs your sign-in code. It signs the person out everywhere. Nobody can remove themselves, so one always stays.
- **History**: every invite, cancelled invite, arrival and removal, with who and when.

## Out of scope

- Product Owners who can see or do only a part. All of them can do the same.
- Making someone a Product Owner who already has an account in an HOA or estate. They need another email address.
- Erasing the name and email of a removed Product Owner from the page. Ask for it in the database until there is a need.
- Emails to the other Product Owners when one is added or removed.

## Capabilities

### New Capabilities

- `auth/product-owners`: who the Product Owners are, and adding and removing them.

### Modified Capabilities

- `auth/membership`: a Product Owner account can also come from the invite of another Product Owner.

## What can go wrong

### Failures

- **The invite email does not arrive.** The invite stays in the list as "Not sent" or "Invited" and can be sent again.
- **Two Product Owners remove each other at the same moment.** One of the two stays.
- **The app moves to another server.** The accounts are in the database and move with it. The settings for the first Product Owner do nothing while there is one.

### Misuse and abuse

- **A phone or computer left open.** Inviting and removing need the sign-in code each time. Wrong codes count towards the same lock as at sign-in.
- **The invite goes to the wrong address.** It can be cancelled, which stops the link at once.
- **A Product Owner who was removed comes back through an invite they sent.** The open invites they sent stop working with them.
- **Someone makes an account with the invited address first.** The invite then gives that account nothing.

### Permissions

- The server refuses everyone but Product Owners. An HOA Admin or an Estate Admin cannot invite one.

### Resident privacy

- The page has no resident on it. The audit trail of an HOA does not show these events.
- Logs and the stored history hold ids only, never a name, an email or a code.
