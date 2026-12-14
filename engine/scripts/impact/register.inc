#include "G4ProcessManager.hh"
#include "G4HadronicProcess.hh"
#include "G4GenericIon.hh"
#include "G4Alpha.hh"

// Replace just the cascade slot for this serial worker, retaining the physics
// list's energy limits and cross sections. The registry owns both models.
extern "C" int observe(int alpha) {
    auto* manager = (alpha ? static_cast<G4ParticleDefinition*>(G4Alpha::Definition()) : G4GenericIon::Definition())->GetProcessManager();
    int installed = 0;
    for (int i=0; i<manager->GetProcessListLength(); ++i) {
        auto* process = dynamic_cast<G4HadronicProcess*>((*manager->GetProcessList())[i]);
        if (!process || process->GetProcessSubType()!=fHadronInelastic) continue;
        for (auto*& model : process->GetHadronicInteractionList()) {
            if (model->GetModelName() != "Binary Light Ion Cascade") continue;
            auto* observed = new ObservedLightIonReaction;
            observed->SetMinEnergy(model->GetMinEnergy());
            observed->SetMaxEnergy(model->GetMaxEnergy());
            model = observed;
            ++installed;
        }
    }
    return installed;
}
extern "C" Sample take_sample() {
    const auto saved = sample;
    sample = {};
    return saved;
}
