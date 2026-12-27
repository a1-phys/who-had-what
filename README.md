# Who Had What

Split a bill by what people actually ordered.

**[Open Who Had What](https://a1-phys.github.io/who-had-what/)**

![A bill for £118.86, split between four people as one bar with a colour for each person](docs/screenshot.png)

- **Tap who had each thing.** Shared things split evenly between whoever is ticked.
- **Service is shared by spending,** so the person who had a salad doesn't tip on the steak.
- **See the working.** Everyone gets a list of what makes up their share.
- **Send it** as a message for the group chat, or as a link that opens the same bill.

No account, no app to install, and no adverts.

## How the pennies work

All sums are done in whole pennies. When something doesn't divide evenly, the odd penny goes to whoever has paid least so far. The shares always add up to the bill exactly, and a test checks that on 2,000 random bills.

Money off is taken before service is added. Anything nobody has claimed is shown separately, not quietly spread across everyone.

## Privacy

The bill is stored in your browser and isn't sent to a server. A copied link holds the whole bill inside it, so anyone you send it to can read it.

## Run it yourself

There is nothing to install or build. Serve the folder and open it:

```sh
python3 -m http.server
```

The tests need Node.js 20 or later: `npm test`. The sums are in `lib.js`, and the page is in `app.js`.

## Licence

[MIT](LICENSE). The typeface is [Gabarito](https://github.com/naipefoundry/gabarito), under the [SIL Open Font License](fonts/OFL.txt).
