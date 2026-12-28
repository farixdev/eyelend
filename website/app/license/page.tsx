import { Page } from "@/components/ui";
import { JsonLd, crumbs, meta } from "@/lib/seo";
import { site } from "@/lib/site";

export const metadata = meta("/license", "MIT License and Open Source Credits", "Eyelend is open source under the MIT License. Read the license and the main open source projects it uses.");

const uses: [string, string][] = [["Flutter", "BSD 3-Clause"], ["flutter_webrtc", "MIT"], ["mobile_scanner", "BSD 3-Clause"], ["Electron", "MIT"], ["WebRTC", "BSD 3-Clause"], ["Koffi", "MIT"], ["ws", "MIT"], ["Bricolage Grotesque font", "SIL Open Font License 1.1"]];

export default function License() {
  return (
    <Page title="License" lead="Eyelend is open source. You may use, change and share it.">
      <div className="prose">
        <h2>MIT License</h2>
        <p>Copyright (c) 2026 Faris (@farixdev)</p>
        <p>Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the “Software”), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:</p>
        <p>The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.</p>
        <p>THE SOFTWARE IS PROVIDED “AS IS”, WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.</p>
        <h2>Built with</h2>
        <div className="table"><table><thead><tr><th>Project</th><th>License</th></tr></thead><tbody>{uses.map(([a, b]) => <tr key={a}><td>{a}</td><td>{b}</td></tr>)}</tbody></table></div>
        <p>The full list is in the phone app under How it works, Open source licenses, and in the <a href={site.repo}>source code</a>.</p>
      </div>
      <JsonLd data={crumbs([["License", "/license"]])} />
    </Page>
  );
}
