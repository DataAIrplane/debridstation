# Questions fréquentes

<!-- description: Les questions les plus fréquentes sur DebridStation : légalité, matériel, coût, Plex, livres, téléphone, sécurité et mises à jour. -->

Les réponses courtes aux questions qu'on se pose avant d'installer DebridStation, et un lien vers le détail.

## Est-ce légal ?

Les outils, oui : BitTorrent, le téléchargement direct, AllDebrid et les \*arr sont légaux. Ce que vous téléchargez peut ne pas l'être : passer par AllDebrid change le chemin des fichiers, pas leur statut juridique. Voir [Et la légalité ?](legalite.html).

## Faut-il forcément un NAS Synology ?

Pour Download Station, oui : c'est lui qui rapatrie les fichiers. Les \*arr et DebridStation tournent sur n'importe quelle machine Linux de la maison (mini-PC, Raspberry Pi, autre NAS avec Docker). Sans Synology, RDT-Client est le meilleur choix : voir [Et sans Synology ?](comment-ca-marche.html#et-sans-synology).

## Combien ça coûte ?

DebridStation et les \*arr sont gratuits. Il faut seulement un abonnement AllDebrid, un service payant. L'application nzb360 est gratuite à installer, mais limitée tant qu'on ne paie pas.

## Faut-il ouvrir un port sur la box ?

Non, aucun. Tout se passe sur votre réseau local, et la maison ne fait que des téléchargements directs. N'exposez jamais sur Internet les interfaces des \*arr, la page d'état ni sqlite-web : elles ne sont pas faites pour ça. Pour tout piloter hors de chez vous, passez par un VPN.

## Plex est-il obligatoire ?

Non, il est facultatif. Il affiche les films et les séries rangés par les \*arr, avec leur affiche et leur résumé, et retient ce que vous avez vu. Plex ne gère ni les ebooks ni les livres audio : ceux de Chaptarr arrivent dans leur dossier.

## Et les livres ?

Chaptarr, la suite de Readarr, s'occupe des livres audio et des ebooks, auteur par auteur. Il se règle exactement comme Radarr et Sonarr, et DebridStation le traite de la même façon.

## Les \*arr voient-ils où en est un téléchargement ?

Non. Avec le client Torrent Blackhole, ils voient seulement le fichier arriver, ou l'échec quand DebridStation abandonne un torrent. La page d'état de DebridStation, elle, montre où en est chaque torrent.

## Que se passe-t-il si un torrent ne se télécharge pas ?

DebridStation le relance à chaque passage. S'il reste en erreur plus d'un jour, par exemple parce que plus personne ne le partage, il est abandonné : DebridStation prévient l'\*arr qui l'avait demandé, qui le met sur liste noire et cherche une autre version tout seul. Voir [Les états d'un torrent](comment-ca-marche.html#les-etats-dun-torrent).

## Ma clé AllDebrid est-elle envoyée quelque part ?

Elle reste dans le fichier de réglages de DebridStation, sur votre machine, et n'est envoyée qu'à AllDebrid. Les clés des \*arr ne servent qu'à les joindre sur votre réseau local. Ce site ne vous demande jamais aucune clé.

## Peut-on tout piloter depuis le téléphone ?

Oui, avec nzb360 sur Android : ajouter un film, une série ou un auteur, voir le calendrier des sorties, suivre la file d'attente. Voir [Piloter depuis le téléphone](au-quotidien.html#piloter-depuis-le-telephone-avec-nzb360).

## Comment mettre à jour DebridStation ?

Une seule commande, dans le dossier de DebridStation : voir [Mettre à jour](au-quotidien.html#mettre-a-jour).

## Où signaler un problème ou proposer une amélioration ?

Sur [GitHub](https://github.com/DataAIrplane/debridstation/issues), en joignant si possible le journal de DebridStation. Avant, jetez un œil à la page [Dépannage](depannage.html).
