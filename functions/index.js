const functions = require("firebase-functions");
const admin = require("firebase-admin");

admin.initializeApp();
const db = admin.firestore();

// Cloud Function to save route
exports.saveRoute = functions.https.onRequest(async (req, res) => {
    try {
        const { start, end, distance, duration } = req.body;

        if (!start || !end || !distance || !duration) {
            return res.status(400).send({ error: "Missing parameters" });
        }

        await db.collection("routes").add({
            start,
            end,
            distance,
            duration,
            timestamp: admin.firestore.FieldValue.serverTimestamp(),
        });

        return res.status(200).send({ status: "success" });
    } catch (error) {
        console.error(error);
        return res.status(500).send({ error: error.message });
    }
});
