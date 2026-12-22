<script setup lang="ts">
import LegalLayout from '../components/LegalLayout.vue';
import ContactEmail from '../components/ContactEmail.vue';
import ExternalLink from '../components/ExternalLink.vue';
import { legalContact } from '../legal-contact';
</script>

<template>
  <LegalLayout active="datenschutz">
      <h1>Datenschutzerklärung</h1>
      <h2>Verantwortliche Person</h2>
      <p>{{ legalContact.name }}<br />{{ legalContact.street }}<br />{{ legalContact.city }}<br />E-Mail: <ContactEmail /></p>

      <h2>Bereitstellung und Hosting</h2>
      <p>Dieses Angebot wird auf einem selbst verwalteten virtuellen Server (VPS) bei IONOS betrieben. Auch die Nameserver werden selbst verwaltet. Beim Aufruf erhält der Server technische Verbindungsdaten, insbesondere die IP-Adresse, den Zeitpunkt und die angeforderte Ressource. Server, Plesk und gegebenenfalls vorgeschaltete Dienste können Zugriffs- und Fehlerprotokolle erstellen. Diese dienen der Bereitstellung, Sicherheit und Fehleranalyse.</p>
      <p>Für Website-Protokolle ist in Plesk eine Aufbewahrung von sieben Tagen eingestellt. Die Protokolle werden täglich rotiert; dabei werden IP-Adressen anonymisiert. Vor der Rotation können sie noch vollständig in den aktuellen Protokollen stehen.</p>
      <p>Weitere Informationen: <ExternalLink href="https://www.ionos.de/datenschutzerklaerung">Datenschutzerklärung von IONOS</ExternalLink>.</p>

      <h2>Standort und Adresssuche</h2>
      <p>Sie können eine Adresse suchen, einen Punkt auf der Karte auswählen oder die Standortfunktion Ihres Browsers verwenden. Die Standortfunktion wird erst auf Ihre Anforderung und nach einer entsprechenden Browserfreigabe genutzt. Sie können die Freigabe in den Browsereinstellungen ändern oder widerrufen.</p>
      <p>Bei der Adresssuche wird der Suchtext über unseren Server an <ExternalLink href="https://photon.komoot.io/">Photon (Komoot)</ExternalLink> übermittelt. Bei der Ermittlung einer Adresse aus Koordinaten werden die Koordinaten an Photon übertragen. Für die Wetterabfrage erhält <ExternalLink href="https://open-meteo.com/en/docs">Open-Meteo</ExternalLink> die gewählten Koordinaten über unseren Server. Die Anbieter erhalten dabei auch technische Verbindungsdaten unseres Servers.</p>
      <p>Für die Zuordnung zu Veedeln gleicht die Anwendung den ausgewählten Standort lokal im Browser mit hinterlegten Stadtteilgrenzen ab; zur Berücksichtigung von Grenznähe werden Stadtteile bis 250 m Entfernung einbezogen. Dabei werden keine zusätzlichen Standortdaten an Dritte übertragen. Die Grenzdaten stammen von <ExternalLink href="https://www.openstreetmap.org/copyright">OpenStreetMap-Mitwirkenden</ExternalLink> und stehen unter der <ExternalLink href="https://opendatacommons.org/licenses/odbl/1-0/">Open Database License (ODbL) 1.0</ExternalLink>.</p>

      <h2>Speicherung im Browser</h2>
      <p>Die Anwendung speichert Ihren ausgewählten Standort, eine gegebenenfalls abweichende Abfuhradresse, das Erscheinungsbild und Sharing-Filter im lokalen Speicher Ihres Browsers. Diese Einstellungen bleiben bis zur Änderung oder Löschung im Browser erhalten. Die Standort- und Abfuhrangaben können Sie in der Standortauswahl entfernen; sämtliche Website-Daten lassen sich in den Browsereinstellungen löschen.</p>
      <p>Die Anwendung selbst verwendet keine Analyse- oder Werbe-Cookies.</p>

      <h2>Karte und weitere Datenquellen</h2>
      <p>Die Karte lädt Kartenbilder direkt von OpenStreetMap. Dabei stellt Ihr Browser eine Verbindung zum Kartendienst her; insbesondere Ihre IP-Adresse und die angeforderten Kartenausschnitte können dort verarbeitet werden. Weitere Informationen: <ExternalLink href="https://osmfoundation.org/wiki/Privacy_Policy">Datenschutzhinweise der OpenStreetMap Foundation</ExternalLink>.</p>
      <p>Unser Server ruft außerdem Daten bei folgenden Diensten ab:</p>
      <ul>
        <li><ExternalLink href="https://www.wettergefahren.de/warnungen/warnsituation.html">Deutscher Wetterdienst</ExternalLink> für Wetterwarnungen und <ExternalLink href="https://www.pegelonline.wsv.de/">PEGELONLINE</ExternalLink> für den Rheinpegel.</li>
        <li><ExternalLink href="https://www.awbkoeln.de/abfuhrkalender">AWB Köln</ExternalLink> für die Adresssuche und Abfuhrtermine. Dabei werden die eingegebene Abfuhradresse beziehungsweise Straßenkennung und Hausnummer übermittelt.</li>
        <li><ExternalLink href="https://koelnbaeder.de/">KölnBäder</ExternalLink> und <ExternalLink href="https://app.eaero.de/">eaero</ExternalLink> für Öffnungszeiten des ausgewählten Bades.</li>
        <li><ExternalLink href="https://nominatim.openstreetmap.org/">OpenStreetMap-Nominatim</ExternalLink> für die Suche der nächstgelegenen Bus- und Straßenbahnhaltestellen sowie <ExternalLink href="https://efa.vrr.de/vrr/">VRS/VRR-EFA</ExternalLink> für deren Abfahrten.</li>
        <li><ExternalLink href="https://auskunft.kvb-koeln.de/">KVB-Auskunfts-API</ExternalLink> wird ausschließlich in der Datenschutzerklärung genannt und nicht als Web-App-Link in der Oberfläche verwendet.</li>
        <li><ExternalLink href="https://www.nextbike.de/">nextbike</ExternalLink>, <ExternalLink href="https://mobidata-bw.de/">MobiData BW</ExternalLink>, <ExternalLink href="https://ridedott.com/">Dott</ExternalLink> und <ExternalLink href="https://www.mobilitaetsdaten.nrw/">MOBIDROM</ExternalLink> für Sharing-Daten. Die in der Anwendung verwendeten Umkreisberechnungen erfolgen auf unserem Server.</li>
      </ul>
      <p>Bei diesen Serverabfragen erhalten die Datenquellen technische Verbindungsdaten unseres Servers. Wenn Sie einen externen Link öffnen, verbindet sich Ihr Browser unmittelbar mit dem jeweiligen Anbieter; dabei gelten dessen Datenschutzhinweise.</p>

      <h2>Kontaktaufnahme</h2>
      <p>Wenn Sie uns kontaktieren, verarbeiten wir die übermittelten Kontaktinformationen und den Inhalt Ihrer Nachricht zur Bearbeitung Ihrer Anfrage. E-Mails an die angegebene Adresse werden auf unserem Server an ein anderes Postfach weitergeleitet und lokal gelesen.</p>

      <h2>Rechtsgrundlagen, Empfänger und Speicherdauer</h2>
      <p>Je nach Verarbeitung können insbesondere eine Einwilligung nach Art. 6 Abs. 1 Satz 1 Buchstabe a DSGVO oder berechtigte Interessen an der Bereitstellung und Sicherheit des Angebots nach Art. 6 Abs. 1 Satz 1 Buchstabe f DSGVO in Betracht kommen.</p>

      <h2>Ihre Rechte</h2>
      <p>Sie haben im Rahmen der gesetzlichen Voraussetzungen insbesondere das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung und Datenübertragbarkeit sowie das Recht, einer Verarbeitung zu widersprechen. Eine erteilte Einwilligung können Sie mit Wirkung für die Zukunft widerrufen.</p>
      <p>Sie können sich bei einer Datenschutzaufsichtsbehörde beschweren, zum Beispiel bei der <ExternalLink href="https://www.ldi.nrw.de/">Landesbeauftragten für Datenschutz und Informationsfreiheit Nordrhein-Westfalen</ExternalLink>.</p>
  </LegalLayout>
</template>
