# Frequently asked questions

<!-- description: The most common questions about DebridStation: legality, hardware, cost, Plex, books, phone, security and updates. -->

Short answers to the questions people ask before installing DebridStation, with a link to the details.

## Is it legal?

The tools are: BitTorrent, direct download, AllDebrid and the \*arr apps are legal. What you download may not be: going through AllDebrid changes the path the files take, not their legal status. See [Is it legal?](is-it-legal.html).

## Do I need a Synology NAS?

For Download Station, yes: it is what brings the files home. The \*arr apps and DebridStation run on any Linux machine in the house (mini PC, Raspberry Pi, another NAS with Docker). Without a Synology, RDT-Client is the best choice: see [And without a Synology?](how-it-works.html#and-without-a-synology).

## How much does it cost?

DebridStation and the \*arr apps are free. You only need an AllDebrid subscription, a paid service. The nzb360 app is free to install, but limited until you pay.

## Do I need to open a port on my router?

No, none. Everything happens on your local network, and the house only does direct downloads. Never expose the \*arr interfaces, the status page or sqlite-web to the Internet: they are not made for it. To drive everything from outside, go through a VPN.

## Is Plex required?

No, it is optional. It shows the movies and series filed by the \*arr apps, with their poster and summary, and remembers what you have watched. Plex handles neither ebooks nor audiobooks: Chaptarr's go to their folder.

## What about books?

Chaptarr, the successor to Readarr, takes care of audiobooks and ebooks, author by author. It is set up exactly like Radarr and Sonarr, and DebridStation treats it the same way.

## Can the \*arr apps see how far a download has got?

No. With the Torrent Blackhole client, they only see the file arrive, or the failure when DebridStation abandons a torrent. DebridStation's status page, on the other hand, shows where each torrent is.

## What happens if a torrent won't download?

DebridStation retries it on every pass. If it stays in error for more than a day, for example because nobody shares it any more, it is abandoned: DebridStation tells the \*arr that asked for it, which blocklists it and searches for another release on its own. See [The states of a torrent](how-it-works.html#the-states-of-a-torrent).

## Is my AllDebrid key sent anywhere?

It stays in DebridStation's settings file, on your machine, and is only sent to AllDebrid. The \*arr keys are only used to reach them on your local network. This site never asks you for any key.

## Is DebridStation in English?

This guide is. DebridStation itself, its status page and its log messages are in French; the guide explains what each one means.

## Can I drive everything from my phone?

Yes, with nzb360 on Android: add a movie, a series or an author, see the release calendar, follow the queue. See [Drive it from your phone](day-to-day.html#drive-it-from-your-phone-with-nzb360).

## How do I update DebridStation?

A single command, in DebridStation's folder: see [Updating](day-to-day.html#updating).

## Where do I report a problem or suggest an improvement?

On [GitHub](https://github.com/DataAIrplane/debridstation/issues), attaching DebridStation's log if you can. Before that, have a look at the [Troubleshooting](troubleshooting.html) page.
